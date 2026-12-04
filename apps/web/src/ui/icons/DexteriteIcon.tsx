// SPDX-License-Identifier: AGPL-3.0-only
// The Dextérité logo mark, as the "Icon / dexterite" component of the Penpot file. It starts as
// a copy of the Lucide "bird" icon (ISC, https://lucide.dev): change the paths here (and in
// Penpot) to change the logo everywhere.
import { createLucideIcon } from 'lucide-react';

export const DexteriteIcon = createLucideIcon('dexterite', [
  ['path', { d: 'M16 7h.01', key: 'eye' }],
  ['path', { d: 'M3.4 18H12a8 8 0 0 0 8-8V7a4 4 0 0 0-7.28-2.3L2 20', key: 'body' }],
  ['path', { d: 'm20 7 2 .5-2 .5', key: 'beak' }],
  ['path', { d: 'M10 18v3', key: 'leg-1' }],
  ['path', { d: 'M14 17.75V21', key: 'leg-2' }],
  ['path', { d: 'M7 18a6 6 0 0 0 3.84-10.61', key: 'wing' }],
]);
