const fs = require('fs');
const path = require('path');
function getLines(dir) {
    let files = fs.readdirSync(dir);
    for (const file of files) {
        const full = path.join(dir, file);
        if (fs.statSync(full).isDirectory()) {
            getLines(full);
        } else if (full.endsWith('.ts') || full.endsWith('.tsx')) {
            const lines = fs.readFileSync(full, 'utf8').split('\n').length;
            console.log(lines + ' : ' + full);
        }
    }
}
getLines('src');
