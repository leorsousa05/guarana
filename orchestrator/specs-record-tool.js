import path from 'node:path';

export function createSpecsRecordTool({ directory, isChildSession }) {
  const specsString = { type: 'string' };
  const specsStringArray = { type: 'array', items: specsString };
  return {
    description: 'Record a worker-specs handoff using the project-local Specs recorder. Returns changed paths and validation. Use schema v1 for a task, or v2 for known-issue status updates with an optional task.',
    args: {
      schema: { type: 'string', enum: ['v1', 'v2'] },
      task: {
        type: 'object',
        properties: {
          slug: specsString, title: specsString, featurePath: specsString, trackerName: specsString,
          status: { type: 'string', enum: ['SPECIFIED', 'TASKED', 'IMPLEMENTED', 'VALIDATED', 'SHIPPED'] },
          goal: specsString, requirements: specsStringArray, assumptions: specsStringArray,
          scope: specsStringArray, acceptanceCriteria: specsStringArray, pendingWrites: specsStringArray,
          next: specsString, proof: specsStringArray, currentStep: specsString,
          changePath: specsString, removeTrackerNames: specsStringArray, shipped: { type: 'boolean' },
          verification: {
            type: 'object',
            properties: { independent: { type: 'boolean' }, result: specsString, verifier: specsString },
            additionalProperties: false,
          },
        },
        required: [
          'slug', 'title', 'featurePath', 'trackerName', 'status', 'goal', 'requirements',
          'assumptions', 'scope', 'acceptanceCriteria', 'pendingWrites', 'next', 'proof',
        ],
        additionalProperties: false,
      },
      knownIssueStatusUpdates: {
        type: 'array',
        items: {
          type: 'object',
          properties: { heading: specsString, status: specsString },
          required: ['heading', 'status'],
          additionalProperties: false,
        },
      },
    },
    execute: async (args, context) => {
      const sessionID = context?.sessionID;
      if (context?.agent !== 'worker-specs' || typeof sessionID !== 'string' || !sessionID.trim()
        || !await isChildSession(sessionID)) {
        return JSON.stringify({ ok: false, error: 'guarana_specs_record requires a worker-specs Task session.' });
      }
      try {
        const { default: { recordSpecs } } = await import('./spec-record.cjs');
        return JSON.stringify(recordSpecs(JSON.stringify(args), path.resolve(directory)));
      } catch (error) {
        return JSON.stringify({ ok: false, error: error.message });
      }
    },
  };
}
