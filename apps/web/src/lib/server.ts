// SPDX-License-Identifier: AGPL-3.0-only
// The server the app talks to. On the web it is always the server that serves the app, so it
// cannot be changed here: choosing a server belongs to the mobile app.

export function serverHost(): string {
  return typeof location === 'undefined' ? '' : location.host;
}
