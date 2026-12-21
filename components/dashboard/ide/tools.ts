export type Script = { id: string; path: string; source: string; kind: string };
export type Snapshot = { name: string; files: Script[] };
export const toolNames = [
  'Run module tests',
  'Find in project',
  'Configuration',
  'Version history',
  'API reference',
  'Inspector',
  'Publish readiness',
  'Editor preferences',
] as const;
export type Tool = (typeof toolNames)[number];

export const eventSnippet = `local Players = game:GetService("Players")
Players.PlayerAdded:Connect(function(player)
    assert(player.UserId > 0, "Expected a player ID")
    print("Welcome", player.Name)
end)
`;

export type Field = { key: string; label: string; type: string; value: string; description: string };
const start = '-- Ro-Link settings begin';
const end = '-- Ro-Link settings end';

export function configBlock(source: string) {
  const first = source.indexOf(start),
    last = source.indexOf(end);
  if (first === -1 && last === -1)
    return /^(?:\s*local\s+)?\s*CONFIG\s*=/m.test(source) ? null : { fields: [] as Field[], rest: source };
  if (first !== 0 || last < 0) return null;
  try {
    const fields: Field[] = JSON.parse(source.split('\n')[1].slice(3));
    if (
      !Array.isArray(fields) ||
      fields.some(
        (f) =>
          !f ||
          !['integer', 'bool', 'string'].includes(f.type) ||
          [f.label, f.description, f.key, f.value].some((value) => typeof value !== 'string'),
      ) ||
      generateConfig(fields) !== source.slice(0, last + end.length)
    )
      return null;
    return { fields, rest: source.slice(last + end.length).replace(/^\n\n/, '') };
  } catch {
    return null;
  }
}
export function generateConfig(fields: Field[]) {
  const quote = JSON.stringify;
  return [
    start,
    '-- ' + quote(fields),
    'local CONFIG = {',
    ...fields.map(
      (f) =>
        '    [' +
        quote(f.key) +
        '] = { Type = ' +
        quote(f.type) +
        ', Label = ' +
        quote(f.label) +
        ', Short_Description = ' +
        quote(f.description) +
        ', Default = ' +
        (f.type === 'string'
          ? quote(f.value)
          : f.type === 'bool'
            ? String(f.value === 'true')
            : String(Number(f.value))) +
        ' },',
    ),
    '}',
    end,
  ].join('\n');
}
export function changes(before: Script[], after: Script[]) {
  const original = new Map(before.map((f) => [f.path, f.source]));
  const current = new Map(after.map((f) => [f.path, f.source]));
  return [...new Set([...original.keys(), ...current.keys()])].flatMap((path) => {
    if (original.get(path) === current.get(path)) return [];
    return [(original.has(path) ? (current.has(path) ? 'Modified ' : 'Removed ') : 'Added ') + path];
  });
}
