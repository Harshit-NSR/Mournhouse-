import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const DRIVE_SCOPES = ['https://www.googleapis.com/auth/drive.readonly'] as const;

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of DRIVE_SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({
  prompt: 'select_account',
});

let isSigningIn = false;
// Keep OAuth access token strictly in JS memory (never localStorage/sessionStorage)
let cachedAccessToken: string | null = null;

export interface DriveItem {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
}

export interface ImportedAssetRecord {
  name: string;
  relativePath: string;
  size: number;
  modifiedAt: string;
}

export const DRIVE_FOLDER_MIME = 'application/vnd.google-apps.folder';

const ASSET_EXTENSION_RE = /\.(glb|gltf|bin|png|jpe?g|webp|hdr|exr|zip|blend|obj|mtl|fbx)$/i;

export function isSupportedAssetName(name: string): boolean {
  return ASSET_EXTENSION_RE.test(name.trim());
}

export function initDriveAuth(
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
): () => void {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.();
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.();
    }
  });
}

export async function googleDriveSignIn(): Promise<{ user: User; accessToken: string }> {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Could not obtain a Google Drive access token.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export function getCachedDriveToken(): string | null {
  return cachedAccessToken;
}

export function clearCachedDriveToken(): void {
  cachedAccessToken = null;
}

export async function logoutDrive(): Promise<void> {
  await auth.signOut();
  cachedAccessToken = null;
}

export class DriveAuthExpiredError extends Error {
  constructor(message = 'Google Drive session expired. Please sign in again.') {
    super(message);
    this.name = 'DriveAuthExpiredError';
  }
}

export async function listDriveFolderContents(
  accessToken: string,
  folderId: string = 'root',
  searchQuery: string = ''
): Promise<DriveItem[]> {
  const safeParentId = folderId.replace(/[^A-Za-z0-9_-]/g, '');
  const escapedSearch = searchQuery.trim().replace(/['\\]/g, '');
  const clauses: string[] = ['trashed = false'];

  if (escapedSearch) {
    clauses.push(`name contains '${escapedSearch}'`);
  } else {
    clauses.push(`'${safeParentId || 'root'}' in parents`);
  }

  const params = new URLSearchParams({
    q: clauses.join(' and '),
    fields: 'files(id,name,mimeType,size,modifiedTime)',
    orderBy: 'folder,name',
    pageSize: '200',
    includeItemsFromAllDrives: 'true',
    supportsAllDrives: 'true',
  });

  const resp = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (resp.status === 401) {
    clearCachedDriveToken();
    throw new DriveAuthExpiredError();
  }
  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`Unable to read Google Drive folder (HTTP ${resp.status}). ${errText}`.trim());
  }

  const data = (await resp.json()) as { files?: DriveItem[] };
  return data.files ?? [];
}

export async function importDriveFileToWorkspace(
  accessToken: string,
  file: DriveItem,
  subfolder?: string
): Promise<ImportedAssetRecord> {
  const resp = await fetch('/api/drive/import', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      fileId: file.id,
      fileName: file.name,
      subfolder: subfolder || undefined,
    }),
  });

  if (resp.status === 401) {
    clearCachedDriveToken();
    throw new DriveAuthExpiredError();
  }
  const payload = (await resp.json().catch(() => ({}))) as {
    error?: string;
    file?: ImportedAssetRecord & { modifiedAt?: string };
  };
  if (!resp.ok || !payload.file) {
    throw new Error(payload.error || `Failed to import ${file.name}`);
  }
  return {
    name: payload.file.name,
    relativePath: payload.file.relativePath,
    size: payload.file.size,
    modifiedAt: payload.file.modifiedAt ?? new Date().toISOString(),
  };
}

export async function fetchWorkspaceImportedAssets(): Promise<ImportedAssetRecord[]> {
  const resp = await fetch('/api/drive/imported');
  if (!resp.ok) {
    throw new Error('Unable to inspect imported workspace assets.');
  }
  const data = (await resp.json()) as { files?: ImportedAssetRecord[] };
  return data.files ?? [];
}
