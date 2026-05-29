import fs from 'fs';
import path from 'path';

const gradlewPath = path.join(process.cwd(), 'android', 'gradlew');

try {
  if (fs.existsSync(gradlewPath)) {
    fs.chmodSync(gradlewPath, 0o755);
    console.log('Successfully set executable permissions for gradlew');
  } else {
    console.error('gradlew not found at', gradlewPath);
  }
} catch (err) {
  console.error('Error setting permissions:', err);
}
