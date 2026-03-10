import React, { useState, useRef, useEffect } from 'react';
import { Upload, Image as ImageIcon, Download, Loader2, X, RefreshCw, Layers, Settings, LogOut, LogIn, Save } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  auth, db, googleProvider, signInWithPopup, onAuthStateChanged, 
  doc, setDoc, onSnapshot, User 
} from './firebase';

export default function App() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasApiKey, setHasApiKey] = useState<boolean | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [customApiKey, setCustomApiKey] = useState('');
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
    });
    return () => unsubscribe();
  }, []);

  // Settings listener
  useEffect(() => {
    const path = 'settings/picsart';
    const unsubscribe = onSnapshot(doc(db, 'settings', 'picsart'), (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data();
        setCustomApiKey(data.picsartApiKey || '');
        setHasApiKey(true);
      } else {
        // If no Firestore setting, check environment variable
        fetch('/api/config-check')
          .then(res => res.json())
          .then(data => setHasApiKey(data.hasApiKey))
          .catch(() => setHasApiKey(false));
      }
    }, (err) => {
      console.error('Firestore Error: ', JSON.stringify({
        error: err.message,
        operationType: 'get',
        path: path,
        authInfo: {
          userId: auth.currentUser?.uid,
          email: auth.currentUser?.email,
          emailVerified: auth.currentUser?.emailVerified,
          isAnonymous: auth.currentUser?.isAnonymous,
        }
      }));
      // Fallback to config check if permission denied
      fetch('/api/config-check')
        .then(res => res.json())
        .then(data => setHasApiKey(data.hasApiKey))
        .catch(() => setHasApiKey(false));
    });
    return () => unsubscribe();
  }, []);

  const handleLogin = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: any) {
      setError('Login failed: ' + err.message);
    }
  };

  const handleLogout = () => auth.signOut();

  const saveSettings = async () => {
    if (!user) return;
    setIsSavingSettings(true);
    const path = 'settings/picsart';
    try {
      await setDoc(doc(db, 'settings', 'picsart'), {
        picsartApiKey: customApiKey,
        updatedAt: new Date().toISOString()
      });
      setShowSettings(false);
    } catch (err: any) {
      console.error('Firestore Error: ', JSON.stringify({
        error: err.message,
        operationType: 'write',
        path: path,
        authInfo: {
          userId: auth.currentUser?.uid,
          email: auth.currentUser?.email,
          emailVerified: auth.currentUser?.emailVerified,
          isAnonymous: auth.currentUser?.isAnonymous,
        }
      }));
      setError('Failed to save settings: ' + err.message);
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) {
        setError('File size must be less than 10MB');
        return;
      }
      setSelectedFile(file);
      setPreviewUrl(URL.createObjectURL(file));
      setResultUrl(null);
      setError(null);
    }
  };

  const handleRemoveBackground = async () => {
    if (!selectedFile) return;

    setIsLoading(true);
    setError(null);

    const formData = new FormData();
    formData.append('image', selectedFile);

    try {
      const headers: Record<string, string> = {};
      if (customApiKey) {
        headers['x-picsart-api-key'] = customApiKey;
      }

      const response = await fetch('/api/remove-bg', {
        method: 'POST',
        body: formData,
        headers: headers
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.details || data.error || 'Failed to remove background');
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      setResultUrl(url);
    } catch (err: any) {
      setError(err.message || 'An error occurred while processing the image.');
    } finally {
      setIsLoading(false);
    }
  };

  const reset = () => {
    setSelectedFile(null);
    setPreviewUrl(null);
    setResultUrl(null);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const downloadImage = () => {
    if (!resultUrl) return;
    const link = document.createElement('a');
    link.href = resultUrl;
    link.download = `removed-bg-${Date.now()}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white font-sans selection:bg-emerald-500/30">
      {/* Header */}
      <header className="border-b border-white/10 bg-black/50 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-emerald-500 rounded-lg flex items-center justify-center">
              <Layers className="w-5 h-5 text-black" />
            </div>
            <span className="font-bold text-xl tracking-tight">BG REMOVER</span>
          </div>
          
          <div className="flex items-center gap-4">
            {user ? (
              <div className="flex items-center gap-3">
                <button 
                  onClick={() => setShowSettings(true)}
                  className="p-2 hover:bg-white/5 rounded-full transition-colors text-white/60 hover:text-white"
                  title="Settings"
                >
                  <Settings className="w-5 h-5" />
                </button>
                <div className="hidden md:block text-right">
                  <p className="text-xs font-medium">{user.displayName}</p>
                  <p className="text-[10px] text-white/40">{user.email}</p>
                </div>
                <button 
                  onClick={handleLogout}
                  className="p-2 hover:bg-red-500/10 rounded-full transition-colors text-white/60 hover:text-red-500"
                  title="Logout"
                >
                  <LogOut className="w-5 h-5" />
                </button>
              </div>
            ) : (
              <button 
                onClick={handleLogin}
                className="flex items-center gap-2 px-4 py-2 bg-white/5 hover:bg-white/10 rounded-lg text-sm font-medium transition-colors border border-white/10"
              >
                <LogIn className="w-4 h-4" />
                Login
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-12 md:py-20">
        <AnimatePresence>
          {showSettings && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
            >
              <motion.div 
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                className="bg-[#141414] border border-white/10 rounded-3xl p-8 w-full max-w-md shadow-2xl"
              >
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-2xl font-bold tracking-tight">API Settings</h2>
                  <button onClick={() => setShowSettings(false)} className="p-2 hover:bg-white/5 rounded-full">
                    <X className="w-5 h-5" />
                  </button>
                </div>
                
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-mono text-white/40 uppercase tracking-widest mb-2">
                      Picsart API Key
                    </label>
                    <input 
                      type="password"
                      value={customApiKey}
                      onChange={(e) => setCustomApiKey(e.target.value)}
                      placeholder="Enter your API key..."
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 focus:outline-none focus:border-emerald-500 transition-colors"
                    />
                    <p className="mt-2 text-[10px] text-white/30 leading-relaxed">
                      Your API key is stored securely in Firestore and used for background removal requests.
                    </p>
                  </div>
                  
                  <button 
                    onClick={saveSettings}
                    disabled={isSavingSettings}
                    className="w-full py-4 bg-emerald-500 hover:bg-emerald-400 disabled:bg-emerald-500/50 text-black font-bold rounded-xl flex items-center justify-center gap-2 transition-all active:scale-95 mt-4"
                  >
                    {isSavingSettings ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
                    Save Configuration
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {hasApiKey === false && (
          <motion.div 
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-8 p-4 bg-amber-500/10 border border-amber-500/20 rounded-2xl flex items-center gap-3 text-amber-500"
          >
            <RefreshCw className="w-5 h-5 animate-spin" />
            <div className="text-sm">
              <p className="font-bold">API Key Missing</p>
              <p className="opacity-80">Please login and click the gear icon to add your Picsart API key. This will save it securely in your database.</p>
            </div>
          </motion.div>
        )}

        <div className="text-center mb-12">
          <motion.h1 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-4xl md:text-6xl font-bold mb-4 tracking-tight"
          >
            Remove backgrounds <span className="text-emerald-500 italic">instantly.</span>
          </motion.h1>
          <motion.p 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="text-white/60 text-lg max-w-2xl mx-auto"
          >
            Upload your image and let our AI handle the rest. Professional quality results in seconds.
          </motion.p>
        </div>

        <div className="grid grid-cols-1 gap-8">
          {!selectedFile ? (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="relative group"
            >
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileSelect}
                accept="image/*"
                className="hidden"
              />
              <div 
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-white/10 rounded-3xl p-12 md:p-24 flex flex-col items-center justify-center gap-6 cursor-pointer transition-all hover:border-emerald-500/50 hover:bg-emerald-500/5 group"
              >
                <div className="w-20 h-20 bg-white/5 rounded-full flex items-center justify-center group-hover:scale-110 transition-transform duration-500">
                  <Upload className="w-8 h-8 text-emerald-500" />
                </div>
                <div className="text-center">
                  <p className="text-xl font-medium mb-1">Click to upload or drag and drop</p>
                  <p className="text-white/40">PNG, JPG or WEBP (max. 10MB)</p>
                </div>
              </div>
            </motion.div>
          ) : (
            <div className="space-y-8">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Original Preview */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs font-mono text-white/40 uppercase tracking-wider">
                    <span>Original</span>
                    <button onClick={reset} className="hover:text-white flex items-center gap-1 transition-colors">
                      <X className="w-3 h-3" /> Remove
                    </button>
                  </div>
                  <div className="aspect-square rounded-2xl overflow-hidden bg-white/5 border border-white/10 relative">
                    <img 
                      src={previewUrl!} 
                      alt="Original" 
                      className="w-full h-full object-contain"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                </div>

                {/* Result Preview */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs font-mono text-white/40 uppercase tracking-wider">
                    <span>Result</span>
                    {resultUrl && (
                      <span className="text-emerald-500">Ready</span>
                    )}
                  </div>
                  <div className="aspect-square rounded-2xl overflow-hidden bg-[url('https://www.transparenttextures.com/patterns/carbon-fibre.png')] bg-white/5 border border-white/10 relative flex items-center justify-center">
                    <AnimatePresence mode="wait">
                      {isLoading ? (
                        <motion.div 
                          key="loading"
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          className="flex flex-col items-center gap-4"
                        >
                          <Loader2 className="w-10 h-10 text-emerald-500 animate-spin" />
                          <p className="text-sm text-white/60 animate-pulse">Processing image...</p>
                        </motion.div>
                      ) : resultUrl ? (
                        <motion.img 
                          key="result"
                          initial={{ opacity: 0, scale: 0.9 }}
                          animate={{ opacity: 1, scale: 1 }}
                          src={resultUrl} 
                          alt="Result" 
                          className="w-full h-full object-contain"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="flex flex-col items-center gap-4 text-white/20">
                          <ImageIcon className="w-12 h-12" />
                          <p className="text-sm">Ready to process</p>
                        </div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              </div>

              {/* Actions */}
              <div className="flex flex-col md:flex-row items-center justify-center gap-4">
                {!resultUrl ? (
                  <button
                    onClick={handleRemoveBackground}
                    disabled={isLoading}
                    className="w-full md:w-auto px-8 py-4 bg-emerald-500 hover:bg-emerald-400 disabled:bg-emerald-500/50 text-black font-bold rounded-xl flex items-center justify-center gap-2 transition-all active:scale-95"
                  >
                    {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <RefreshCw className="w-5 h-5" />}
                    Remove Background
                  </button>
                ) : (
                  <>
                    <button
                      onClick={downloadImage}
                      className="w-full md:w-auto px-8 py-4 bg-white hover:bg-white/90 text-black font-bold rounded-xl flex items-center justify-center gap-2 transition-all active:scale-95"
                    >
                      <Download className="w-5 h-5" />
                      Download PNG
                    </button>
                    <button
                      onClick={reset}
                      className="w-full md:w-auto px-8 py-4 bg-white/5 hover:bg-white/10 text-white font-bold rounded-xl flex items-center justify-center gap-2 transition-all active:scale-95 border border-white/10"
                    >
                      Upload New
                    </button>
                  </>
                )}
              </div>

              {error && (
                <motion.div 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-red-500/10 border border-red-500/20 text-red-500 p-4 rounded-xl text-center text-sm"
                >
                  {error}
                </motion.div>
              )}
            </div>
          )}
        </div>
      </main>

      {/* Footer */}
      <footer className="py-12 border-t border-white/5 text-center text-white/20 text-sm">
        <p>&copy; {new Date().getFullYear()} Background Remover. All rights reserved.</p>
      </footer>
    </div>
  );
}
