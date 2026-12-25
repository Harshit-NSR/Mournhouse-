import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  Download,
  FileArchive,
  FileBox,
  Folder,
  FolderSync,
  Image as ImageIcon,
  Loader2,
  LogOut,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  DRIVE_FOLDER_MIME,
  DriveAuthExpiredError,
  DriveItem,
  ImportedAssetRecord,
  fetchWorkspaceImportedAssets,
  googleDriveSignIn,
  importDriveFileToWorkspace,
  initDriveAuth,
  isSupportedAssetName,
  listDriveFolderContents,
  logoutDrive,
} from '../services/driveAuth';

interface DriveImportModalProps {
  open: boolean;
  onClose: () => void;
}

interface Crumb {
  id: string;
  name: string;
}

function formatBytes(raw?: number | string): string {
  const n = typeof raw === 'string' ? Number(raw) : raw;
  if (!n || !Number.isFinite(n)) return '—';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function renderItemIcon(item: DriveItem) {
  if (item.mimeType === DRIVE_FOLDER_MIME) {
    return <Folder className="h-4 w-4 text-[#b8914f] shrink-0" />;
  }
  const lower = item.name.toLowerCase();
  if (lower.endsWith('.zip') || lower.endsWith('.blend')) {
    return <FileArchive className="h-4 w-4 text-[#c9bfae] shrink-0" />;
  }
  if (/\.(png|jpe?g|webp|hdr|exr)$/.test(lower)) {
    return <ImageIcon className="h-4 w-4 text-[#7c90a8] shrink-0" />;
  }
  return <FileBox className="h-4 w-4 text-[#e7e2d9] shrink-0" />;
}

export const DriveImportModal: React.FC<DriveImportModalProps> = ({ open, onClose }) => {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [breadcrumbs, setBreadcrumbs] = useState<Crumb[]>([{ id: 'root', name: 'My Drive' }]);
  const [searchText, setSearchText] = useState('');
  const [items, setItems] = useState<DriveItem[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  const [syncingLabel, setSyncingLabel] = useState<string | null>(null);
  const [syncProgress, setSyncProgress] = useState<{ done: number; total: number } | null>(null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [workspaceFiles, setWorkspaceFiles] = useState<ImportedAssetRecord[]>([]);

  const currentFolder = breadcrumbs[breadcrumbs.length - 1];

  const refreshWorkspaceFiles = useCallback(async () => {
    try {
      const files = await fetchWorkspaceImportedAssets();
      setWorkspaceFiles(files);
    } catch {
      // Ignore background refresh error
    }
  }, []);

  useEffect(() => {
    const unsubscribe = initDriveAuth(
      (signedInUser, accessToken) => {
        setUser(signedInUser);
        setToken(accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  const loadFolder = useCallback(
    async (accessToken: string, folderId: string, query: string) => {
      setLoadingList(true);
      setListError(null);
      try {
        const list = await listDriveFolderContents(accessToken, folderId, query);
        setItems(list);
      } catch (err) {
        if (err instanceof DriveAuthExpiredError) {
          setNeedsAuth(true);
          setToken(null);
          setAuthNotice(err.message);
        } else {
          setListError(err instanceof Error ? err.message : 'Unable to browse Google Drive.');
        }
      } finally {
        setLoadingList(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!open) return;
    refreshWorkspaceFiles();
  }, [open, refreshWorkspaceFiles]);

  useEffect(() => {
    if (!open || needsAuth || !token) return;
    loadFolder(token, currentFolder.id, searchText);
  }, [open, needsAuth, token, currentFolder.id, searchText, loadFolder]);

  const handleLogin = async () => {
    setIsSigningIn(true);
    setAuthNotice(null);
    try {
      const result = await googleDriveSignIn();
      setUser(result.user);
      setToken(result.accessToken);
      setNeedsAuth(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in was cancelled or blocked.';
      setAuthNotice(msg.includes('popup') ? 'Pop-up was closed or blocked. Please allow pop-ups and try again.' : msg);
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await logoutDrive();
    setUser(null);
    setToken(null);
    setNeedsAuth(true);
    setItems([]);
    setBreadcrumbs([{ id: 'root', name: 'My Drive' }]);
  };

  const handleImportSingle = async (item: DriveItem) => {
    if (!token) return;
    setSyncingLabel(`Importing ${item.name}...`);
    setSyncMessage(null);
    setListError(null);
    try {
      const subfolder = currentFolder.id === 'root' ? undefined : currentFolder.name;
      const saved = await importDriveFileToWorkspace(token, item, subfolder);
      await refreshWorkspaceFiles();
      setSyncMessage(`Saved ${saved.relativePath} (${formatBytes(saved.size)})`);
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        setNeedsAuth(true);
        setToken(null);
        setAuthNotice(err.message);
      } else {
        setListError(err instanceof Error ? err.message : `Failed to import ${item.name}`);
      }
    } finally {
      setSyncingLabel(null);
    }
  };

  const handleSyncFolderRecursive = async (folderId: string, folderLabel: string) => {
    if (!token) return;
    setSyncingLabel(`Scanning "${folderLabel}"...`);
    setSyncProgress(null);
    setSyncMessage(null);
    setListError(null);

    try {
      const queue: Array<{ id: string; relPath: string; depth: number }> = [
        { id: folderId, relPath: folderId === 'root' ? '' : folderLabel, depth: 0 },
      ];
      const filesToImport: Array<{ item: DriveItem; subfolder: string }> = [];

      while (queue.length > 0) {
        const next = queue.shift()!;
        const entries = await listDriveFolderContents(token, next.id, '');
        for (const entry of entries) {
          if (entry.mimeType === DRIVE_FOLDER_MIME) {
            if (next.depth < 3) {
              queue.push({
                id: entry.id,
                relPath: next.relPath ? `${next.relPath}/${entry.name}` : entry.name,
                depth: next.depth + 1,
              });
            }
          } else if (isSupportedAssetName(entry.name)) {
            filesToImport.push({ item: entry, subfolder: next.relPath });
          }
        }
      }

      if (filesToImport.length === 0) {
        setSyncMessage('No supported 3D models (.glb, .gltf, .bin, .zip, .blend, textures) found in this folder.');
        setSyncingLabel(null);
        return;
      }

      setSyncProgress({ done: 0, total: filesToImport.length });
      let importedCount = 0;

      for (const entry of filesToImport) {
        setSyncingLabel(`Syncing ${entry.item.name}...`);
        await importDriveFileToWorkspace(token, entry.item, entry.subfolder || undefined);
        importedCount += 1;
        setSyncProgress({ done: importedCount, total: filesToImport.length });
      }

      await refreshWorkspaceFiles();
      setSyncMessage(`Synced ${importedCount} file${importedCount === 1 ? '' : 's'} into public/assets/imported/. Tell the assistant to wire them in!`);
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        setNeedsAuth(true);
        setToken(null);
        setAuthNotice(err.message);
      } else {
        setListError(err instanceof Error ? err.message : 'Folder sync failed.');
      }
    } finally {
      setSyncingLabel(null);
      setSyncProgress(null);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#040507]/90 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drive-import-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col border border-[#c9bfae]/25 bg-[#101216] text-[#e7e2d9] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#c9bfae]/15 px-4 py-3 sm:px-6 shrink-0">
          <div className="flex items-center gap-2.5">
            <FolderSync className="h-5 w-5 text-[#b8914f]" />
            <div>
              <h2 id="drive-import-title" className="font-display text-base sm:text-lg font-bold tracking-[0.1em]">
                Google Drive Asset Sync
              </h2>
              <p className="text-[11px] text-[#c9bfae]/70">
                Browse your Drive and sync .glb, .gltf, .bin, textures, or .zip packs straight into the game
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Google Drive importer"
            className="flex h-9 w-9 items-center justify-center border border-[#c9bfae]/20 text-[#c9bfae] hover:border-[#b8914f] hover:text-[#e7e2d9]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 space-y-4">
          {isCheckingAuth ? (
            <div className="flex items-center justify-center py-12 text-xs text-[#c9bfae]/80 gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-[#b8914f]" />
              <span>Checking Google Drive session...</span>
            </div>
          ) : needsAuth ? (
            <div className="border border-[#c9bfae]/15 bg-[#14171d] p-6 sm:p-8 text-center space-y-5">
              <div className="space-y-2 max-w-md mx-auto">
                <h3 className="font-display text-lg font-semibold text-[#f0ebe1]">
                  Connect Your Google Drive
                </h3>
                <p className="text-xs sm:text-sm text-[#c9bfae]/80 leading-relaxed">
                  Sign in with your Google account to browse your Drive folders privately (read-only) and sync all your 3D models and textures without making links public.
                </p>
              </div>

              {authNotice && (
                <div className="mx-auto max-w-md border border-[#8f2429]/60 bg-[#8f2429]/15 px-3 py-2 text-xs text-[#f0b4b7]">
                  {authNotice}
                </div>
              )}

              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={handleLogin}
                  disabled={isSigningIn}
                  className="gsi-material-button inline-flex h-10 items-center rounded bg-white px-4 text-sm font-medium text-[#1f1f1f] shadow hover:bg-[#f6f6f6] active:bg-[#eeeeee] disabled:opacity-60 transition-colors"
                >
                  <div className="gsi-material-button-content-wrapper flex items-center gap-3">
                    <div className="gsi-material-button-icon h-[18px] w-[18px]">
                      <svg
                        version="1.1"
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 48 48"
                        style={{ display: 'block' }}
                      >
                        <path
                          fill="#EA4335"
                          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                        />
                        <path
                          fill="#4285F4"
                          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                        />
                        <path
                          fill="#34A853"
                          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                        />
                        <path fill="none" d="M0 0h48v48H0z" />
                      </svg>
                    </div>
                    <span className="gsi-material-button-contents">
                      {isSigningIn ? 'Signing in...' : 'Sign in with Google'}
                    </span>
                  </div>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Signed-in user bar + search */}
              <div className="flex flex-wrap items-center justify-between gap-2 border border-[#c9bfae]/15 bg-[#15181e] px-3 py-2">
                <div className="text-xs text-[#c9bfae]">
                  Signed in as{' '}
                  <span className="font-medium text-[#f0ebe1]">
                    {user?.email || user?.displayName || 'Google User'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => token && loadFolder(token, currentFolder.id, searchText)}
                    disabled={loadingList || Boolean(syncingLabel)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs border border-[#c9bfae]/20 hover:border-[#b8914f] disabled:opacity-40"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${loadingList ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs border border-[#c9bfae]/20 text-[#c9bfae] hover:border-[#8f2429] hover:text-[#f0b4b7]"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Sign out</span>
                  </button>
                </div>
              </div>

              {/* Search & Breadcrumbs */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1 text-xs">
                  {breadcrumbs.map((crumb, idx) => (
                    <React.Fragment key={crumb.id}>
                      {idx > 0 && <ChevronRight className="h-3.5 w-3.5 text-[#c9bfae]/45" />}
                      <button
                        type="button"
                        onClick={() => {
                          setSearchText('');
                          setBreadcrumbs(breadcrumbs.slice(0, idx + 1));
                        }}
                        className={`px-1.5 py-0.5 transition-colors ${
                          idx === breadcrumbs.length - 1 && !searchText
                            ? 'font-semibold text-[#b8914f]'
                            : 'text-[#c9bfae]/80 hover:text-[#f0ebe1]'
                        }`}
                      >
                        {crumb.name}
                      </button>
                    </React.Fragment>
                  ))}
                </div>

                <div className="relative w-full sm:w-60">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#c9bfae]/50" />
                  <input
                    type="text"
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    placeholder="Search Drive files..."
                    className="w-full border border-[#c9bfae]/20 bg-[#0b0d10] py-1.5 pl-8 pr-3 text-xs text-[#e7e2d9] placeholder:text-[#c9bfae]/40 focus:border-[#b8914f]"
                  />
                </div>
              </div>

              {/* Action bar for syncing current folder */}
              {!searchText && (
                <div className="flex flex-wrap items-center justify-between gap-2 border border-[#b8914f]/35 bg-[#b8914f]/10 px-3 py-2">
                  <span className="text-xs text-[#e7e2d9]">
                    Open a folder with your models, then click <strong>Sync Entire Folder</strong> (includes subfolders & textures).
                  </span>
                  <button
                    type="button"
                    disabled={Boolean(syncingLabel)}
                    onClick={() => handleSyncFolderRecursive(currentFolder.id, currentFolder.name)}
                    className="inline-flex items-center gap-1.5 bg-[#b8914f] px-3 py-1.5 text-xs font-semibold text-[#090a0c] hover:bg-[#cca35d] disabled:opacity-50"
                  >
                    <FolderSync className="h-3.5 w-3.5" />
                    <span>Sync Entire Folder</span>
                  </button>
                </div>
              )}

              {/* Live progress / messages */}
              {syncingLabel && (
                <div className="flex items-center justify-between gap-3 border border-[#b8914f]/40 bg-[#181a20] px-3 py-2 text-xs">
                  <div className="flex items-center gap-2 text-[#f0ebe1]">
                    <Loader2 className="h-4 w-4 animate-spin text-[#b8914f]" />
                    <span>{syncingLabel}</span>
                  </div>
                  {syncProgress && (
                    <span className="font-mono-tabular text-[#b8914f]">
                      {syncProgress.done} / {syncProgress.total}
                    </span>
                  )}
                </div>
              )}

              {syncMessage && (
                <div className="flex items-center gap-2 border border-[#4a7c59]/60 bg-[#4a7c59]/15 px-3 py-2 text-xs text-[#cde8d4]">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#72b886]" />
                  <span>{syncMessage}</span>
                </div>
              )}

              {listError && (
                <div className="border border-[#8f2429]/60 bg-[#8f2429]/15 px-3 py-2 text-xs text-[#f0b4b7]">
                  {listError}
                </div>
              )}

              {/* Drive File List */}
              <div className="max-h-64 overflow-y-auto border border-[#c9bfae]/15 bg-[#0b0d10] divide-y divide-[#c9bfae]/10">
                {loadingList ? (
                  <div className="space-y-2 p-3">
                    <div className="h-7 w-full animate-pulse bg-[#181c23]" />
                    <div className="h-7 w-full animate-pulse bg-[#181c23]" />
                    <div className="h-7 w-3/4 animate-pulse bg-[#181c23]" />
                  </div>
                ) : items.length === 0 ? (
                  <div className="p-6 text-center text-xs text-[#c9bfae]/60">
                    No files found in this Drive view.
                  </div>
                ) : (
                  items.map((item) => {
                    const isFolder = item.mimeType === DRIVE_FOLDER_MIME;
                    const supported = isFolder || isSupportedAssetName(item.name);
                    return (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-3 px-3 py-2 hover:bg-[#14171d]"
                      >
                        {isFolder ? (
                          <button
                            type="button"
                            onClick={() => {
                              setSearchText('');
                              setBreadcrumbs((prev) => [...prev, { id: item.id, name: item.name }]);
                            }}
                            className="flex flex-1 items-center gap-2.5 text-left text-xs text-[#f0ebe1] hover:text-[#b8914f] truncate"
                          >
                            {renderItemIcon(item)}
                            <span className="truncate font-medium">{item.name}</span>
                          </button>
                        ) : (
                          <div className="flex flex-1 items-center gap-2.5 text-xs truncate">
                            {renderItemIcon(item)}
                            <span className={`truncate ${supported ? 'text-[#e7e2d9]' : 'text-[#c9bfae]/45'}`}>
                              {item.name}
                            </span>
                            <span className="ml-auto font-mono-tabular text-[11px] text-[#c9bfae]/55 shrink-0">
                              {formatBytes(item.size)}
                            </span>
                          </div>
                        )}

                        {isFolder ? (
                          <button
                            type="button"
                            disabled={Boolean(syncingLabel)}
                            onClick={() => handleSyncFolderRecursive(item.id, item.name)}
                            className="shrink-0 border border-[#c9bfae]/25 px-2.5 py-1 text-[11px] text-[#e7e2d9] hover:border-[#b8914f] hover:text-[#b8914f] disabled:opacity-40"
                          >
                            Sync Folder
                          </button>
                        ) : supported ? (
                          <button
                            type="button"
                            disabled={Boolean(syncingLabel)}
                            onClick={() => handleImportSingle(item)}
                            className="inline-flex shrink-0 items-center gap-1 border border-[#c9bfae]/25 px-2.5 py-1 text-[11px] text-[#e7e2d9] hover:border-[#b8914f] hover:text-[#b8914f] disabled:opacity-40"
                          >
                            <Download className="h-3 w-3" />
                            <span>Import</span>
                          </button>
                        ) : (
                          <span className="shrink-0 text-[10px] text-[#c9bfae]/40">Unsupported</span>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* Workspace Synced Assets List */}
          <div className="space-y-1.5 border-t border-[#c9bfae]/15 pt-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#e7e2d9]">
                Synced in Workspace ({workspaceFiles.length})
              </span>
              <span className="font-mono-tabular text-[11px] text-[#c9bfae]/60">
                public/assets/imported/
              </span>
            </div>
            {workspaceFiles.length === 0 ? (
              <p className="text-[11px] text-[#c9bfae]/55">
                No files synced yet. Once synced here, ask in chat to wire them into the mansion.
              </p>
            ) : (
              <div className="max-h-28 overflow-y-auto border border-[#c9bfae]/15 bg-[#0b0d10] px-3 py-1.5 divide-y divide-[#c9bfae]/8">
                {workspaceFiles.map((f) => (
                  <div key={f.relativePath} className="flex items-center justify-between py-1 text-[11px]">
                    <span className="truncate text-[#e7e2d9]">{f.relativePath}</span>
                    <span className="ml-3 font-mono-tabular text-[#c9bfae]/60 shrink-0">
                      {formatBytes(f.size)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end border-t border-[#c9bfae]/15 px-4 py-3 sm:px-6 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] px-4 border border-[#c9bfae]/25 text-xs font-medium text-[#e7e2d9] hover:border-[#b8914f]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
