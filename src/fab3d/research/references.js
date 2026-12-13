import database from '../../../data/references.json' with { type: 'json' };
export const referenceDatabase = database;
export function referencesForModel(model) {
  const ids = new Set(model?.referenceIds || []);
  return database.references.filter(reference => ids.has(reference.id));
}
