import fs from 'node:fs';

// Fastest nested JSON -> dotted-column CSV flattener.
// Reads /input/<id>.in, writes /output/<id>.out (MAKEFUN_*_DIR when set).
const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

const inName = fs.readdirSync(inDir)[0];
const data = JSON.parse(fs.readFileSync(inDir + '/' + inName, 'utf8'));

// Column interning: full dotted name -> id, id -> name.
const colIndex = new Map();
const colNames = [];

function intern(name) {
  let id = colIndex.get(name);
  if (id === undefined) {
    id = colNames.length;
    colNames.push(name);
    colIndex.set(name, id);
  }
  return id;
}

// Flatten every row once into [colId, cell, colId, cell, ...] pairs.
const rowPairs = [];
const keyStack = [];
const valStack = [];

for (let r = 0; r < data.length; r++) {
  const row = data[r];
  const pairs = [];
  keyStack.length = 0;
  valStack.length = 0;
  for (const k in row) {
    keyStack.push(k);
    valStack.push(row[k]);
  }
  while (keyStack.length) {
    const k = keyStack.pop();
    const v = valStack.pop();
    if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
      for (const kk in v) {
        keyStack.push(k + '.' + kk);
        valStack.push(v[kk]);
      }
    } else {
      let cell;
      if (v === null) cell = '';
      else if (typeof v === 'string') cell = v;
      else if (typeof v === 'object') cell = JSON.stringify(v);
      else cell = String(v);
      pairs.push(intern(k), cell);
    }
  }
  rowPairs.push(pairs);
}

// Default sort = UTF-16 code-unit order, exactly what the spec asks.
const sorted = colNames.slice().sort();
const perm = new Array(colNames.length);
for (let i = 0; i < sorted.length; i++) perm[colIndex.get(sorted[i])] = i;

const nCols = sorted.length;
const QUOTE = /[",\r\n]/;

function quote(s) {
  return QUOTE.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

const header = new Array(nCols);
for (let i = 0; i < nCols; i++) header[i] = quote(sorted[i]);
const lines = [header.join(',')];

for (let r = 0; r < rowPairs.length; r++) {
  const pairs = rowPairs[r];
  // Holes in the array join as empty cells, so no fill pass is needed.
  const cells = new Array(nCols);
  for (let p = 0; p < pairs.length; p += 2) {
    cells[perm[pairs[p]]] = quote(pairs[p + 1]);
  }
  lines.push(cells.join(','));
}

const outName = inName.endsWith('.in') ? inName.slice(0, -3) + '.out' : inName + '.out';
fs.writeFileSync(outDir + '/' + outName, lines.join('\n') + '\n');
