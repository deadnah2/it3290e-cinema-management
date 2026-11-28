// Vẽ schema.svg và schema.png từ schema.dbml, xuất cạnh file dbml
const fs = require('fs');
const path = require('path');
const { Parser } = require('@dbml/core');
const { Graphviz } = require('@hpcc-js/wasm-graphviz');
const { Resvg } = require('@resvg/resvg-js');

const dbmlPath = process.argv[2];
const schema = new Parser().parse(fs.readFileSync(dbmlPath, 'utf8'), 'dbmlv2').schemas[0];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const findTable = (name) => schema.tables.find((t) => t.name === name);

const fkCols = new Set();
for (const ref of schema.refs) {
  const child = ref.endpoints.find((e) => e.relation === '*');
  child.fieldNames.forEach((f) => fkCols.add(`${child.tableName}.${f}`));
}

function pkColsOf(table) {
  const cols = new Set(table.fields.filter((f) => f.pk).map((f) => f.name));
  for (const idx of table.indexes) {
    if (idx.pk) idx.columns.forEach((c) => cols.add(c.value));
  }
  return cols;
}

function tableLabel(table) {
  const color = table.headerColor || '#455A64';
  const pks = pkColsOf(table);
  const rows = table.fields.map((f) => {
    const keys = [];
    if (pks.has(f.name)) keys.push('<FONT COLOR="#B8860B"><B>PK</B></FONT>');
    if (fkCols.has(`${table.name}.${f.name}`)) keys.push('<FONT COLOR="#1565C0"><B>FK</B></FONT>');
    if (f.unique) keys.push('<FONT COLOR="#78909C"><B>UQ</B></FONT>');
    const name = pks.has(f.name) ? `<B>${esc(f.name)}</B>` : esc(f.name);
    const nullable = !f.not_null && !pks.has(f.name) ? '<FONT COLOR="#B0BEC5"> null</FONT>' : '';
    const cell = 'BORDER="1" SIDES="T" COLOR="#ECEFF1"';
    return `<TR><TD PORT="${f.name}_l" ${cell} ALIGN="LEFT" WIDTH="38"><FONT POINT-SIZE="9">${keys.join(' ') || ' '}</FONT></TD>`
      + `<TD ${cell} ALIGN="LEFT">${name}</TD>`
      + `<TD PORT="${f.name}_r" ${cell} ALIGN="RIGHT"><FONT COLOR="#78909C">${esc(f.type.type_name)}</FONT>${nullable}</TD></TR>`;
  });
  return `<<TABLE BORDER="1" COLOR="${color}" CELLBORDER="0" CELLSPACING="0" CELLPADDING="5" BGCOLOR="white">`
    + `<TR><TD COLSPAN="3" BGCOLOR="${color}"><FONT COLOR="white" POINT-SIZE="13"><B>${esc(table.name)}</B></FONT></TD></TR>`
    + rows.join('')
    + '</TABLE>>';
}

function legendLabel() {
  const groups = schema.tableGroups.map((g) =>
    `<TD BGCOLOR="${g.color}" WIDTH="14"> </TD><TD ALIGN="LEFT">${esc(g.note || g.name)}   </TD>`).join('');
  return '<<TABLE BORDER="0" CELLSPACING="4" CELLPADDING="2">'
    + '<TR><TD ALIGN="LEFT" COLSPAN="20"><FONT POINT-SIZE="22"><B>Cinema Management System</B></FONT><FONT POINT-SIZE="14" COLOR="#607D8B">   Sơ đồ CSDL (PostgreSQL)</FONT></TD></TR>'
    + `<TR>${groups}</TR>`
    + '<TR><TD ALIGN="LEFT" COLSPAN="20"><FONT POINT-SIZE="11" COLOR="#455A64">'
    + 'PK khóa chính   FK khóa ngoại   UQ duy nhất   null = được phép rỗng   '
    + 'Đường nối: vạch ngang ở bảng cha (một), chân chim ở bảng con (nhiều), vòng tròn = khóa ngoại được phép rỗng. Màu đường = màu bảng cha'
    + '</FONT></TD></TR></TABLE>>';
}

const lines = [
  'digraph erd {',
  '  graph [rankdir=LR, splines=true, nodesep=0.35, ranksep=1.1, pad=0.5, bgcolor="white", fontname="Arial", labelloc=t, labeljust=l];',
  '  node [shape=plain, fontname="Arial", fontsize=11];',
  '  edge [dir=both, penwidth=1.3, arrowsize=0.9];',
  `  label=${legendLabel()};`,
];
schema.tables.forEach((t) => lines.push(`  "${t.name}" [label=${tableLabel(t)}];`));

for (const ref of schema.refs) {
  const child = ref.endpoints.find((e) => e.relation === '*');
  const parent = ref.endpoints.find((e) => e.relation === '1');
  const childField = findTable(child.tableName).fields.find((f) => f.name === child.fieldNames[0]);
  const tail = childField.not_null ? 'tee' : 'teeodot';
  const color = findTable(parent.tableName).headerColor || '#607D8B';
  lines.push(`  "${parent.tableName}":"${parent.fieldNames[0]}_r":e -> "${child.tableName}":"${child.fieldNames[0]}_l":w [arrowtail=${tail}, arrowhead=crow, color="${color}"];`);
}
lines.push('}');

(async () => {
  const graphviz = await Graphviz.load();
  const svg = graphviz.dot(lines.join('\n'), 'svg');
  const outBase = path.join(path.dirname(dbmlPath), path.basename(dbmlPath, '.dbml'));
  fs.writeFileSync(`${outBase}.svg`, svg);
  const png = new Resvg(svg, {
    fitTo: { mode: 'zoom', value: 2 },
    background: 'white',
    font: { loadSystemFonts: true, defaultFontFamily: 'Arial' },
  }).render();
  fs.writeFileSync(`${outBase}.png`, png.asPng());
  console.log(`ok ${outBase}.svg ${outBase}.png ${png.width}x${png.height}`);
})();
