import obfuscator from 'javascript-obfuscator';
import fs from 'fs';
import path from 'path';

const distPath = './dist';

function obfuscateDirectory(dir) {
    const files = fs.readdirSync(dir);
    files.forEach(file => {
        const filePath = path.join(dir, file);
        const stat = fs.statSync(filePath);
        
        if (stat.isDirectory()) {
            obfuscateDirectory(filePath);
        } else if (filePath.endsWith('.js')) {
            if (file.includes('vendor')) {
                console.log(`Skipping vendor file: ${filePath}`);
                return;
            }
            console.log(`Obfuscating: ${filePath}`);
            const code = fs.readFileSync(filePath, 'utf8');
            const obfuscatedCode = obfuscator.obfuscate(code, {
                compact: true,
                controlFlowFlattening: false,
                deadCodeInjection: false,
                debugProtection: false,
                disableConsoleOutput: true,
                identifierNamesGenerator: 'hexadecimal',
                log: false,
                numbersToExpressions: false,
                renameGlobals: false,
                selfDefending: false,
                simplify: true,
                splitStrings: false,
                stringArray: true,
                stringArrayCallsTransform: true,
                stringArrayEncoding: ['base64'],
                stringArrayRotate: true,
                stringArrayShuffle: true,
                stringArrayThreshold: 0.75,
                transformObjectKeys: false,
                unicodeEscapeSequence: false
            }).getObfuscatedCode();
            
            fs.writeFileSync(filePath, obfuscatedCode, 'utf8');
        }
    });
}

if (fs.existsSync(distPath)) {
    console.log('Starting JavaScript Obfuscation...');
    obfuscateDirectory(distPath);
    console.log('Obfuscation completed successfully.');
} else {
    console.error('Dist directory not found. Run npm run build first.');
}
