export type TreeNode = {
  name: string;
  path: string;
  dir: boolean;
  children: TreeNode[];
};

/** Trasforma l'elenco piatto restituito dal server in un albero ordinato. */
export function buildTree(items: Array<{ path: string; dir: boolean }>): TreeNode[] {
  const root: TreeNode = { name: '', path: '', dir: true, children: [] };
  for (const item of [...items].sort((a, b) => a.path.localeCompare(b.path))) {
    const parts = item.path.split('/');
    let current = root;
    parts.forEach((part, index) => {
      const path = parts.slice(0, index + 1).join('/');
      let next = current.children.find((child) => child.name === part);
      if (!next) {
        next = { name: part, path, dir: index < parts.length - 1 || item.dir, children: [] };
        current.children.push(next);
      }
      current = next;
    });
  }

  const sort = (node: TreeNode) => {
    node.children.sort((a, b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name));
    node.children.forEach(sort);
  };
  sort(root);
  return root.children;
}
