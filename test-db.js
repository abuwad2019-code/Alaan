import { initializeApp } from 'firebase/app';
import { getFirestore, doc, getDoc } from 'firebase/firestore';
import fs from 'fs';

const config = JSON.parse(fs.readFileSync('./firebase-applet-config.json', 'utf8'));
const app = initializeApp(config);
const db = getFirestore(app, config.firestoreDatabaseId);

async function test() {
  try {
    const d = await getDoc(doc(db, 'admin_config', 'global'));
    console.log("SUCCESS admin_config/global:", d.exists());
  } catch (e) {
    console.error("ERROR admin_config/global:", e.message);
  }
  process.exit(0);
}
test();
