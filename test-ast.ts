import fs from 'fs';
const code = fs.readFileSync('src/App.tsx', 'utf8');
const ts = require('typescript');
const sf = ts.createSourceFile('App.tsx', code, ts.ScriptTarget.Latest, true);

function traverse(node) {
    if (node.kind === ts.SyntaxKind.JsxExpression) {
        // console.log(node);
    }
    ts.forEachChild(node, traverse);
}
traverse(sf);
console.log("AST parsed without breaking");
