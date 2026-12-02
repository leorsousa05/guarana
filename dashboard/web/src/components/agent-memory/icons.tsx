import {
  Activity,
  BadgeCheck,
  Blocks,
  Brain,
  Bug,
  Clock3,
  Code2,
  Ellipsis,
  FileText,
  GitBranch,
  ListChecks,
  Network,
  Search,
  Sparkles,
  Sprout,
  Wrench,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { inSet } from './guards.ts';

export const ROLE_ICON_COMPONENTS: Record<string, LucideIcon> = {
  code: Code2,
  debug: Bug,
  build: Blocks,
  verify: BadgeCheck,
  research: Search,
  plan: GitBranch,
  specs: FileText,
  generic: Network,
  manager: Sprout,
};

export const ACTIVITY_ICON_COMPONENTS: Record<string, LucideIcon> = {
  tool: Wrench,
  'tool-execution': Wrench,
  'skill-execution': Sparkles,
  workflow: GitBranch,
  session: Clock3,
  todo: ListChecks,
  'advisor-dispatch': Sparkles,
  'advisor-execution': Sparkles,
  'memory-injected': Brain,
  'memory-session': Brain,
  tokens: Ellipsis,
  interaction: Activity,
};

const ACTIVITY_ICON_NAMES: ReadonlySet<string> = new Set(Object.keys(ACTIVITY_ICON_COMPONENTS));

export const executionActivityIcon = (value: unknown): string => inSet(ACTIVITY_ICON_NAMES, value) ? value : 'interaction';
