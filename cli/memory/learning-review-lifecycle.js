import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import {
  approveLearningReviewProposal,
  acceptLearningReviewProposal,
  beginApprovedLearningReviewApplication,
  enqueueLearningReviewProposal,
  finishLearningReviewApplication,
  listLearningReviewProposals,
  rejectLearningReviewProposal,
} from './learning-review-queue.js';
import { readWorkflowSettings } from '../orchestrator/workflow-settings.js';

export function createLearningReviewLifecycle({ directory, recordError }) {
  const reviewApprovalsBySession = new Map();
  const reviewProposalSignatures = new Map();
  const globallyBlockedWriteFamilies = new Set();
  const maxReviewApprovalSessions = 256;
  const maxReviewProposalsPerSession = 32;
  const maxReviewProposalSignatures = 4096;

  const proposalWriteMatches = (proposal, handlerName, options = {}) => {
    const { approvalId, ...fields } = options;
    if (proposal.action === 'create_skill' && handlerName === 'skillCreate')
      return isDeepStrictEqual(fields, proposal.skill);
    if (proposal.action === 'update_skill' && handlerName === 'skillUpdate')
      return isDeepStrictEqual(fields, proposal.skill);
    if (proposal.action === 'save_memory' && handlerName === 'memorySaveNode')
      return isDeepStrictEqual(fields, { ...proposal.memory, scope: 'project' });
    if (proposal.action === 'save_memory' && proposal.memory.type === 'decision' && handlerName === 'memorySaveDecision')
      return isDeepStrictEqual(fields, {
        intent: proposal.memory.intent,
        decision: proposal.memory.summary,
        tags: proposal.memory.tags,
        scope: 'project',
      });
    return false;
  };

  const reviewWriteFamily = (value) => {
    if (['create_skill', 'update_skill', 'skillCreate', 'skillUpdate'].includes(value)) return 'skill';
    if (['save_memory', 'memorySaveNode', 'memorySaveDecision'].includes(value)) return 'memory';
    return null;
  };

  const normalizedFingerprint = (value) => String(value || '').normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
  const fingerprint = (kind, value) => {
    const normalized = normalizedFingerprint(value);
    return normalized ? `${kind}:${createHash('sha256').update(normalized).digest('hex')}` : null;
  };
  const proposalWriteFingerprints = (proposal) => proposal.action === 'create_skill' || proposal.action === 'update_skill'
    ? [fingerprint('skill-content', proposal.skill.content)].filter(Boolean)
    : proposal.action === 'save_memory'
      ? [fingerprint('memory-intent', proposal.memory.intent), fingerprint('memory-summary', proposal.memory.summary)].filter(Boolean)
      : [];
  const writeFingerprints = (handlerName, options = {}) => {
    if (['skillCreate', 'skillUpdate'].includes(handlerName)) {
      if (options.scope === 'global') return [];
      return [fingerprint('skill-content', options.content)].filter(Boolean);
    }
    if (['memorySaveNode', 'memorySaveDecision'].includes(handlerName)) {
      if (options.scope === 'global') return [];
      return [fingerprint('memory-intent', options.intent), fingerprint('memory-summary', options.summary ?? options.decision)].filter(Boolean);
    }
    return [];
  };
  const rememberProposalOutcome = (proposal, status) => {
    const family = reviewWriteFamily(proposal.action);
    for (const signature of proposalWriteFingerprints(proposal)) {
      if (!reviewProposalSignatures.has(signature) && reviewProposalSignatures.size >= maxReviewProposalSignatures) {
        if (family) globallyBlockedWriteFamilies.add(family);
        continue;
      }
      const previous = reviewProposalSignatures.get(signature);
      if (previous?.status !== 'rejected') reviewProposalSignatures.set(signature, { status, family });
    }
  };
  const quarantinedProposalError = (handlerName, options) => {
    const family = reviewWriteFamily(handlerName);
    if (family && globallyBlockedWriteFamilies.has(family))
      return { error: `review proposal history reached its safe capacity; ${family} writes are blocked until restart` };
    const match = writeFingerprints(handlerName, options)
      .map((signature) => reviewProposalSignatures.get(signature))
      .find(Boolean);
    if (!match) return null;
    return match.status === 'rejected'
      ? { error: 'the user rejected this reviewer proposal; do not persist the same proposal in another session' }
      : { error: 'this reviewer proposal was already applied; do not replay it' };
  };

  const pendingQueueProposalError = (handlerName, options, queue) => {
    const fingerprints = new Set(writeFingerprints(handlerName, options));
    if (!fingerprints.size) return null;
    const entry = queue.find((candidate) =>
      ['pending', 'approved', 'applying'].includes(candidate.status)
      && proposalWriteFingerprints(candidate.proposal).some((signature) => fingerprints.has(signature)));
    return entry
      ? { error: 'this reviewer proposal is still pending in the durable queue; require exact user approval in its session before writing' }
      : null;
  };

  const hasOpenApproval = (state) => {
    const active = state?.proposals.get(state.activeId);
    return Boolean(active && ['pending', 'approved', 'applying', 'lost'].includes(active.status));
  };

  const reconcileReviewApprovals = () => {
    const queue = listLearningReviewProposals(directory);
    const byId = new Map(queue.map((entry) => [entry.id, entry]));
    for (const entry of queue) {
      if (entry.status === 'applied') rememberProposalOutcome(entry.proposal, 'used');
      else if (entry.status === 'rejected') rememberProposalOutcome(entry.proposal, 'rejected');
    }
    for (const state of reviewApprovalsBySession.values()) {
      for (const entry of state.proposals.values()) {
        if (!['pending', 'approved', 'applying', 'lost'].includes(entry.status)) continue;
        const durable = byId.get(entry.id);
        if (!durable) {
          entry.status = 'lost';
          continue;
        }
        if (durable.status === 'pending') {
          entry.status = 'pending';
          continue;
        }
        if (durable.status === 'approved' && entry.status === 'approved') continue;
        if (durable.status === 'applying' && entry.status === 'applying') continue;
        if (durable.status === 'applied') {
          entry.status = 'used';
          rememberProposalOutcome(entry.proposal, 'used');
        } else if (durable.status === 'rejected') {
          entry.status = 'rejected';
          const family = reviewWriteFamily(entry.proposal.action);
          if (family) state.rejectedFamilies.add(family);
          rememberProposalOutcome(entry.proposal, 'rejected');
        } else {
          // An approval or in-progress claim made outside this session is not
          // authority for a model write in this session.
          entry.status = 'external';
        }
        if (state.activeId === entry.id) state.activeId = null;
      }
    }
    return queue;
  };

  const authorizePersistentWrite = (handlerName, args, context) => {
    const options = args && typeof args === 'object' && !Array.isArray(args) ? args : {};
    const hasApprovalId = Object.hasOwn(options, 'approvalId');
    const sessionID = typeof context?.sessionID === 'string' ? context.sessionID : '';
    const family = reviewWriteFamily(handlerName);
    const hadOpenApproval = [...reviewApprovalsBySession.values()].some(hasOpenApproval);
    let queue;
    try {
      queue = reconcileReviewApprovals();
    } catch (error) {
      if (hasApprovalId || hadOpenApproval)
        return { error: 'learning-review queue is unavailable; refusing to authorize this write' };
      return quarantinedProposalError(handlerName, options) || { options };
    }
    const otherSessionPending = [...reviewApprovalsBySession.entries()].some(([candidateSessionID, candidate]) =>
      candidateSessionID !== sessionID && hasOpenApproval(candidate));
    if (otherSessionPending)
      return { error: 'a reviewer proposal in another session must be resolved before persistent writes' };
    const state = sessionID ? reviewApprovalsBySession.get(sessionID) : null;
    if (!state) {
      if (hasApprovalId) return { error: 'unknown or expired reviewer approval' };
      if (family && globallyBlockedWriteFamilies.has(family))
        return { error: `review proposal history reached its safe capacity; ${family} writes are blocked until restart` };
      return quarantinedProposalError(handlerName, options)
        || pendingQueueProposalError(handlerName, options, queue)
        || { options };
    }

    const active = state.proposals.get(state.activeId);
    if (active?.status === 'lost')
      return { error: 'the reviewer proposal is missing from its durable queue; refusing to authorize writes' };
    if (active?.status === 'pending')
      return { error: `reviewer proposal requires explicit user approval; ask the user to reply exactly: approve ${active.id} (or reject ${active.id})` };
    if (active?.status === 'applying') return { error: 'the approved reviewer write is already in progress' };
    if (active?.status === 'approved') {
      if (options.approvalId !== active.id)
        return { error: `include approvalId ${active.id} to apply the approved proposal` };
      if (!proposalWriteMatches(active.proposal, handlerName, options))
        return { error: 'write must exactly match the reviewed proposal and its approved scope' };
      try {
        beginApprovedLearningReviewApplication(directory, active.id);
      } catch {
        return { error: 'the durable reviewer approval is unavailable or no longer pending' };
      }
      active.status = 'applying';
      return {
        options: Object.fromEntries(Object.entries(options).filter(([key]) => key !== 'approvalId')),
        complete: (result) => {
          if (active.status !== 'applying') return;
          const applied = Boolean(result && typeof result === 'object' && !Object.hasOwn(result, 'error'));
          try {
            finishLearningReviewApplication(directory, active.id, applied);
          } catch (error) {
            recordError(error, sessionID);
          }
          if (applied) {
            active.status = 'used';
            rememberProposalOutcome(active.proposal, 'used');
          } else {
            active.status = 'approved';
          }
        },
      };
    }

    const unresolved = [...state.proposals.values()].find((entry) => ['pending', 'approved', 'applying'].includes(entry.status));
    if (unresolved)
      return { error: `reviewer proposal ${unresolved.id} still awaits explicit user approval` };

    if (hasApprovalId) {
      const referenced = state.proposals.get(options.approvalId);
      if (referenced?.status === 'used') return { error: 'approval for this exact reviewer proposal has already been used' };
      if (referenced?.status === 'rejected') return { error: 'the user rejected this exact reviewer proposal' };
      return { error: 'reviewer approval is unknown or expired' };
    }
    if (family && state.rejectedFamilies.has(family))
      return { error: `the user rejected this reviewer proposal for ${family} in this session; request a fresh review before another ${family} write` };
    return quarantinedProposalError(handlerName, options)
      || pendingQueueProposalError(handlerName, options, queue)
      || { options };
  };

  const activeReviewProposal = (sessionID) => {
    const state = reviewApprovalsBySession.get(sessionID);
    const proposal = state?.proposals.get(state.activeId);
    return proposal && ['pending', 'approved', 'applying'].includes(proposal.status) ? proposal : null;
  };

  const registerReviewProposal = (sessionID, proposal) => {
    for (const [candidateSessionID, candidate] of reviewApprovalsBySession) {
      if (candidateSessionID !== sessionID && hasOpenApproval(candidate)) return null;
    }
    let state = reviewApprovalsBySession.get(sessionID);
    if (!state) {
      if (reviewApprovalsBySession.size >= maxReviewApprovalSessions) {
        const evictable = [...reviewApprovalsBySession.entries()].find(([, candidate]) =>
          !hasOpenApproval(candidate) && candidate.rejectedFamilies.size === 0);
        if (!evictable) return null;
        reviewApprovalsBySession.delete(evictable[0]);
      }
      state = { activeId: null, proposals: new Map(), rejectedFamilies: new Set() };
      reviewApprovalsBySession.set(sessionID, state);
    }
    if (hasOpenApproval(state)) return null;
    while (state.proposals.size >= maxReviewProposalsPerSession) {
      const evictable = [...state.proposals.entries()].find(([, entry]) => !['pending', 'approved', 'applying'].includes(entry.status));
      if (!evictable) return null;
      state.proposals.delete(evictable[0]);
      if (state.activeId === evictable[0]) state.activeId = null;
    }
    const queued = enqueueLearningReviewProposal(directory, proposal);
    const id = queued.id;
    state.proposals.set(id, { id, proposal: structuredClone(queued.proposal), status: 'pending' });
    state.activeId = id;
    return queued;
  };

  const handleReviewApprovalMessage = (input = {}, output = {}) => {
    const role = input?.role ?? output?.message?.role;
    if (role !== 'user') return;
    const sessionID = input?.sessionID || output?.sessionID;
    if (typeof sessionID !== 'string' || !sessionID) return;
    const parts = Array.isArray(output?.parts) ? output.parts : input?.parts;
    const text = Array.isArray(parts)
      ? parts.filter((part) => part?.type === 'text' && typeof part.text === 'string').map((part) => part.text).join('\n').trim()
      : '';
    const match = /^(approve|reject)\s+([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i.exec(text);
    if (!match) return;
    const state = reviewApprovalsBySession.get(sessionID);
    const proposal = state?.proposals.get(state.activeId);
    if (!proposal || proposal.id !== match[2].toLowerCase() || proposal.status !== 'pending') return;
    try {
      if (match[1].toLowerCase() === 'approve') {
        approveLearningReviewProposal(directory, proposal.id);
        proposal.status = 'approved';
      } else {
        rejectLearningReviewProposal(directory, proposal.id);
        proposal.status = 'rejected';
      }
    } catch {
      return;
    }
    if (proposal.status === 'rejected') {
      const family = reviewWriteFamily(proposal.proposal.action);
      if (family) state.rejectedFamilies.add(family);
      rememberProposalOutcome(proposal.proposal, 'rejected');
      if (state.activeId === proposal.id) state.activeId = null;
    }
  };

  const prepareReview = (sessionID) => {
    try {
      reconcileReviewApprovals();
    } catch {
      return { status: 'unavailable', reason: 'review_state_unavailable' };
    }
    const existing = activeReviewProposal(sessionID);
    if (existing) {
      return { status: 'approval_required', approvalId: existing.id, proposal: existing.proposal };
    }
    const activeElsewhere = [...reviewApprovalsBySession.entries()].some(([candidateSessionID, candidate]) =>
      candidateSessionID !== sessionID && hasOpenApproval(candidate));
    if (activeElsewhere) {
      return { status: 'unavailable', reason: 'review_approval_pending_in_another_session' };
    }
    const sessionState = reviewApprovalsBySession.get(sessionID);
    const canEvictProposal = sessionState
      ? [...sessionState.proposals.values()].some((entry) => !['pending', 'approved', 'applying'].includes(entry.status))
      : false;
    const canEvictSession = [...reviewApprovalsBySession.values()].some((candidate) =>
      !hasOpenApproval(candidate) && candidate.rejectedFamilies.size === 0);
    if (sessionState && sessionState.proposals.size >= maxReviewProposalsPerSession && !canEvictProposal) {
      return { status: 'unavailable', reason: 'approval_capacity_reached' };
    }
    if (!sessionState && reviewApprovalsBySession.size >= maxReviewApprovalSessions && !canEvictSession) {
      return { status: 'unavailable', reason: 'approval_capacity_reached' };
    }
    return null;
  };

  const autoAcceptLearningReview = () => {
    try {
      return readWorkflowSettings({ directory, env: process.env })
        .effective.learningReview.autoAccept === true;
    } catch (error) {
      recordError(error);
      return false;
    }
  };

  const queueReviewProposal = async (sessionID, proposal, applyProposal) => {
    const queued = registerReviewProposal(sessionID, proposal);
    if (!queued) return { status: 'unavailable', reason: 'approval_capacity_reached' };
    const response = {
      status: 'approval_required',
      approvalId: queued.id,
      reason: queued.proposal.reason,
      proposal: queued.proposal,
    };
    if (!autoAcceptLearningReview()) return response;

    try {
      const applied = await acceptLearningReviewProposal(directory, queued.id, {
        applyProposal,
      });
      const state = reviewApprovalsBySession.get(sessionID);
      const local = state?.proposals.get(queued.id);
      if (local) local.status = 'used';
      if (state?.activeId === queued.id) state.activeId = null;
      rememberProposalOutcome(queued.proposal, 'used');
      return { status: 'auto_applied', approvalId: queued.id, proposal: queued.proposal, result: applied.result };
    } catch (error) {
      recordError(error, sessionID);
      return { ...response, reason: 'auto_application_failed' };
    }
  };

  return { authorizePersistentWrite, handleReviewApprovalMessage, prepareReview, queueReviewProposal };
}
