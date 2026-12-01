export interface DocumentGroup {
  key: string;
  label: string;
  items: string[];
  children: DocumentGroup[];
}

export interface CountedDocumentGroup extends DocumentGroup {
  children: CountedDocumentGroup[];
  count: number;
}

interface DatedFilename {
  month: string;
  date: string;
}

const fallbackTitle = (rel: string): string => (rel.split('/').pop() ?? '').replace(/\.md$/i, '');

const adrNum = (rel: string): number => {
  const match = String(rel).match(/ADR-(\d+)/i);
  return match ? parseInt(match[1], 10) : Infinity;
};

const folderLabel = (folder: string): string => folder
  .replace(/[-_]+/g, ' ')
  .replace(/\b\w/g, (letter) => letter.toUpperCase());

const datedFilename = (rel: string): DatedFilename | null => {
  const filename = rel.split('/').pop() ?? '';
  const match = filename.match(/^(\d{4})-(\d{2})-(\d{2})(?=-|\.md$)/i);
  if (!match) return null;
  const [, year, month, day] = match;
  const monthNumber = Number(month);
  const dayNumber = Number(day);
  if (monthNumber < 1 || monthNumber > 12 || dayNumber < 1 || dayNumber > 31) return null;
  return { month: `${year}-${month}`, date: `${year}-${month}-${day}` };
};

const monthLabel = (month: string): string => {
  const [year, monthNumber] = month.split('-').map(Number);
  return `${new Intl.DateTimeFormat('en', { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(year, monthNumber - 1, 1)))} ${year}`;
};

const createGroup = (key: string, label: string, items: string[] = [], children: DocumentGroup[] = []): DocumentGroup => ({ key, label, items, children });

const countDocuments = (groups: readonly DocumentGroup[]): number => groups.reduce((count, group) => (
  count + group.items.length + countDocuments(group.children)
), 0);

const countGroup = (group: DocumentGroup): CountedDocumentGroup => {
  const children = group.children.map(countGroup);
  return { ...group, children, count: group.items.length + countDocuments(children) };
};

const addToFolderTree = (root: DocumentGroup, segments: string[], path: string): void => {
  let current = root;
  for (const segment of segments) {
    let child = current.children.find((group) => group.key === `${current.key}/${segment}`);
    if (!child) {
      child = createGroup(`${current.key}/${segment}`, folderLabel(segment));
      current.children.push(child);
    }
    current = child;
  }
  current.items.push(path);
};

export function buildGroups(tree: readonly unknown[] | null | undefined): CountedDocumentGroup[] {
  const strings = (tree || []).filter((path): path is string => typeof path === 'string');
  const candidates = [...new Set(strings.filter((path) => (
    /\.md$/i.test(path) && !/^state\//.test(path)
  )))];
  const hasArchivedArtifacts = candidates.some((path) => (
    /^archive\//i.test(path) && path.toLowerCase() !== 'archive/readme.md'
  ));
  const list = candidates.filter((path) => (
    hasArchivedArtifacts || path.toLowerCase() !== 'archive/readme.md'
  ));
  const groups: DocumentGroup[] = [];

  const decisionPaths = list.filter((path) => /^decisions\//.test(path));
  decisionPaths.sort((a, b) => {
    const aNumber = adrNum(a);
    const bNumber = adrNum(b);
    if (Number.isFinite(aNumber) !== Number.isFinite(bNumber)) return Number.isFinite(aNumber) ? -1 : 1;
    if (Number.isFinite(aNumber) && aNumber !== bNumber) return bNumber - aNumber;
    return a.localeCompare(b);
  });
  if (decisionPaths.length) groups.push(createGroup('decisions', 'Decisions', decisionPaths));

  const changePaths = list.filter((path) => /^changes\//.test(path));
  const changesByMonth = new Map<string, { path: string; date: string }[]>();
  const otherChanges: string[] = [];
  for (const path of changePaths) {
    const dated = datedFilename(path);
    if (!dated) {
      otherChanges.push(path);
      continue;
    }
    const items = changesByMonth.get(dated.month) || [];
    items.push({ path, date: dated.date });
    changesByMonth.set(dated.month, items);
  }
  const changeGroups = [...changesByMonth.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([month, items]) => createGroup(
      `changes:${month}`,
      monthLabel(month),
      items.sort((a, b) => b.date.localeCompare(a.date) || b.path.localeCompare(a.path)).map(({ path }) => path),
    ));
  if (otherChanges.length) changeGroups.push(createGroup('changes:general', 'General', otherChanges.sort()));
  if (changeGroups.length) groups.push(createGroup('changes', 'Changes', [], changeGroups));

  const featurePaths = list.filter((path) => /^features\//.test(path));
  if (featurePaths.length) {
    const features = createGroup('features', 'Features');
    for (const path of featurePaths) {
      const folders = path.slice('features/'.length).split('/').slice(0, -1);
      addToFolderTree(features, folders.length ? folders : ['General / Overview'], path);
    }
    const sortTree = (node: DocumentGroup): void => {
      node.items.sort();
      node.children.sort((a, b) => a.label.localeCompare(b.label));
      node.children.forEach(sortTree);
    };
    sortTree(features);
    groups.push(features);
  }

  const archivePaths = list.filter((path) => /^archive\//i.test(path));
  if (hasArchivedArtifacts) {
    groups.push(createGroup('archive', 'Archive', archivePaths.sort()));
  }

  const foundations = list.filter((path) => /^[^/]+\.md$/i.test(path)).sort();
  if (foundations.length) groups.push(createGroup('foundations', 'Foundations', foundations));

  const claimed = new Set(groups.flatMap((group) => flattenGroups([group])));
  const otherPaths = list.filter((path) => !claimed.has(path));
  if (otherPaths.length) {
    const other = createGroup('other', 'Other');
    for (const path of otherPaths) {
      addToFolderTree(other, path.split('/').slice(0, -1), path);
    }
    const sortTree = (node: DocumentGroup): void => {
      node.items.sort();
      node.children.sort((a, b) => a.label.localeCompare(b.label));
      node.children.forEach(sortTree);
    };
    sortTree(other);
    groups.push(other);
  }

  return groups.map(countGroup);
}

function flattenGroups(groups: readonly DocumentGroup[]): string[] {
  return groups.flatMap((group) => [
    ...group.items,
    ...flattenGroups(group.children || []),
  ]);
}

export function filterDocumentGroups(
  groups: CountedDocumentGroup[],
  titles: Readonly<Record<string, string | undefined>>,
  query?: string | null,
): CountedDocumentGroup[] {
  const needle = String(query || '').trim().toLocaleLowerCase();
  if (!needle) return groups;
  const filter = (group: CountedDocumentGroup): CountedDocumentGroup => {
    const items = group.items.filter((path) => (
      `${titles[path] || fallbackTitle(path)} ${path}`.toLocaleLowerCase().includes(needle)
    ));
    const children = group.children.map(filter).filter((child) => child.count > 0);
    return { ...group, items, children, count: items.length + countDocuments(children) };
  };
  return groups.map(filter).filter((group) => group.count > 0);
}
