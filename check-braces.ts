import fs from 'fs';
const lines = fs.readFileSync('src/App.tsx', 'utf8').split('\n');

let openParen = 0;
let openCurly = 0;

for(let i=0; i<lines.length; i++) {
   const l = lines[i];
   for(let j=0; j<l.length; j++) {
       if (l[j]==='(') openParen++;
       if (l[j]===')') openParen--;
       if (l[j]==='{') openCurly++;
       if (l[j]==='}') openCurly--;
   }
   if (openParen < 0) { console.log('Negative Parens at line ', i+1); openParen = 0; }
   if (openCurly < 0) { console.log('Negative Curlys at line ', i+1); openCurly = 0; }
}
console.log('Final Parens:', openParen, ' Final Curlys:', openCurly);
