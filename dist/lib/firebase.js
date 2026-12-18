import admin from "firebase-admin";
import fs from "node:fs";
import { envUnsafe } from "../config/env.js";
let _app = null;
function getServiceAccount() {
    const json = envUnsafe().FIREBASE_SERVICE_ACCOUNT_JSON;
    const path = envUnsafe().FIREBASE_SERVICE_ACCOUNT_PATH;
    if (json) {
        const parsed = JSON.parse(json);
        return parsed;
    }
    if (path) {
        const raw = fs.readFileSync(path, "utf8");
        return JSON.parse(raw);
    }
    throw new Error("Firebase not configured. Set FIREBASE_SERVICE_ACCOUNT_PATH or FIREBASE_SERVICE_ACCOUNT_JSON.");
}
export function firebaseApp() {
    if (_app)
        return _app;
    if (admin.apps.length > 0) {
        _app = admin.apps[0];
        return _app;
    }
    const serviceAccount = getServiceAccount();
    _app = admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
        projectId: envUnsafe().FIREBASE_PROJECT_ID || serviceAccount.projectId,
    });
    return _app;
}
export function messaging() {
    return firebaseApp().messaging();
}
export function isFirebaseConfigured() {
    const e = envUnsafe();
    return Boolean(e.FIREBASE_SERVICE_ACCOUNT_JSON || e.FIREBASE_SERVICE_ACCOUNT_PATH);
}
//# sourceMappingURL=firebase.js.map