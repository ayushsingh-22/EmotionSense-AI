// Test helper: load a project TS/TSX module in a VM, transpiling its '@/…' and relative imports
// recursively (real project code), with explicit mocks for framework/runtime modules.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const nodeRequire = createRequire(path.join(root, 'package.json'));
const resolveFile = base => ['', '.ts', '.tsx', '/index.ts', '/index.tsx'].map(x => base + x).find(p => fs.existsSync(p) && fs.statSync(p).isFile());

export function loader(mocks = {}, globals = {}) {
  const cache = new Map();
  const load = file => {
    if (cache.has(file)) return cache.get(file).exports;
    const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true, target: ts.ScriptTarget.ES2020 } }).outputText;
    const module = { exports: {} }; cache.set(file, module);
    const req = name => {
      if (name in mocks) return mocks[name];
      if (name.startsWith('@/') || name.startsWith('.')) {
        const target = resolveFile(name.startsWith('@/') ? path.join(root, name.slice(2)) : path.resolve(path.dirname(file), name));
        if (target?.endsWith('.json')) return JSON.parse(fs.readFileSync(target, 'utf8'));
          if (!target) throw new Error(`cannot resolve ${name} from ${file}`);
        return load(target);
      }
      return nodeRequire(name);
    };
    vm.runInNewContext(js, { module, exports: module.exports, require: req, console, process, TextEncoder, URL, Intl, Date, JSON, Promise, Number, Object, Set, Map, Array, Math, Error, setTimeout, clearTimeout, globalThis: globals, ...globals });
    return module.exports;
  };
  return relative => load(resolveFile(path.join(root, relative)));
}
