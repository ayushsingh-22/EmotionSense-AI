import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loader } from './helpers/loadModule.mjs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
function component(path) {
  const module = loader({
    '@/components/auth/AuthGuard': { AuthGuard: ({children}) => children },
    '@/lib/api': { api: {}, getBackendAuthToken: async () => '' },
  })(path.slice(3));
  return module.default || module.WrittenJournals;
}
test('mood form renders its labels, note limit, and history',()=>{const Page=component('../app/mood/page.tsx');const html=renderToStaticMarkup(React.createElement(Page));assert.match(html,/Mood check-in/);assert.match(html,/calm/);assert.match(html,/2000 bytes/);assert.match(html,/Your history/)});
test('written journal and empty library explain their purpose',()=>{const Journal=component('../components/journal/WrittenJournals.tsx');const Library=component('../app/library/page.tsx');assert.match(renderToStaticMarkup(React.createElement(Journal)),/Written by you/);assert.match(renderToStaticMarkup(React.createElement(Library)),/There are no activities here yet/)});
