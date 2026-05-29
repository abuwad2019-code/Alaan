import fs from 'fs';
const lines = fs.readFileSync('src/App.tsx', 'utf8').split('\n');

let stack = [];

for(let i=0; i<lines.length; i++) {
   const l = lines[i];
   // ignore JSX string interpolations like "${...}" for simple test (wait, they have brackets too)
   for(let j=0; j<l.length; j++) {
       if (l[j]==='(' || l[j]==='{') {
           stack.push({char: l[j], line: i+1});
       }
       if (l[j]===')' || l[j]==='}') {
           let expected = l[j] === ')' ? '(' : '{';
           if (stack.length > 0 && stack[stack.length-1].char === expected) {
               stack.pop();
           } else {
               stack.push({char: l[j], line: i+1, mismatched: true});
           }
       }
   }
}
console.log(stack.slice(-5));
