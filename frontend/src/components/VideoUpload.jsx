import React, { useState, useRef } from 'react';
import { Upload, FileVideo, CheckCircle, AlertCircle, Loader2, Clock } from 'lucide-react';

const API_URL = '';

function VideoUpload({ jobs, onUploadComplete }) {
    const [isDragging, setIsDragging] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [error, setError] = useState(null);
    const fileInputRef = useRef(null);

    const handleDragOver = (e) => { e.preventDefault(); setIsDragging(true); };
    const handleDragLeave = () => { setIsDragging(false); };

    const handleDrop = (e) => {
        e.preventDefault();
        setIsDragging(false);
        if (e.dataTransfer.files.length > 0) handleFileUpload(e.dataTransfer.files[0]);
    };

    const handleFileSelect = (e) => {
        if (e.target.files.length > 0) handleFileUpload(e.target.files[0]);
    };

    const handleFileUpload = async (file) => {
        const allowedTypes = ['video/mp4', 'video/avi', 'video/x-msvideo', 'video/quicktime', 'video/webm'];
        if (!allowedTypes.includes(file.type)) {
            setError('Invalid file type. Please upload MP4, AVI, MOV, or WebM files.');
            return;
        }
        if (file.size > 500 * 1024 * 1024) {
            setError('File too large. Maximum size is 500MB.');
            return;
        }

        setError(null);
        setUploading(true);
        setUploadProgress(0);

        const formData = new FormData();
        formData.append('video', file);

        try {
            const xhr = new XMLHttpRequest();
            xhr.upload.onprogress = (e) => {
                if (e.lengthComputable) setUploadProgress(Math.round((e.loaded / e.total) * 100));
            };
            xhr.onload = () => {
                if (xhr.status === 201) {
                    setUploading(false);
                    setUploadProgress(100);
                    if (onUploadComplete) onUploadComplete();
                } else {
                    throw new Error('Upload failed');
                }
            };
            xhr.onerror = () => {
                setError('Upload failed. Please try again.');
                setUploading(false);
            };
            xhr.open('POST', `${API_URL}/api/upload`);
            xhr.send(formData);
        } catch (err) {
            setError(err.message);
            setUploading(false);
        }
    };

    const getStatusBadge = (status) => {
        switch (status) {
            case 'queued':
                return <span className="badge-bauhaus badge-yellow"><Clock size={12} /> Queued</span>;
            case 'processing':
                return <span className="badge-bauhaus badge-blue"><Loader2 size={12} className="animate-spin" /> Processing</span>;
            case 'completed':
                return <span className="badge-bauhaus badge-green"><CheckCircle size={12} /> Done</span>;
            case 'error':
                return <span className="badge-bauhaus badge-red"><AlertCircle size={12} /> Error</span>;
            default:
                return <span className="badge-bauhaus badge-neutral">{status}</span>;
        }
    };

    return (
        <div className="space-y-8 max-w-[1400px] mx-auto w-full pb-12">
            {/* Upload Area */}
            <div
                className="card-bauhaus p-12 border-dashed cursor-pointer transition-all"
                style={{
                    borderStyle: 'dashed',
                    borderWidth: '3px',
                    backgroundColor: isDragging ? 'var(--bauhaus-yellow)' : 'var(--bg-white)',
                }}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
            >
                <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileSelect}
                    accept=".mp4,.avi,.mov,.webm"
                    className="hidden"
                />

                <div className="text-center max-w-md mx-auto">
                    <div className="mx-auto w-20 h-20 rounded-full flex items-center justify-center mb-6"
                        style={{
                            backgroundColor: isDragging ? 'var(--ink)' : 'var(--bg-cream)',
                            border: 'var(--border-heavy)',
                        }}>
                        {uploading ? (
                            <Loader2 className="w-8 h-8 animate-spin" style={{ color: 'var(--bauhaus-blue)' }} />
                        ) : (
                            <Upload className="w-8 h-8" style={{ color: isDragging ? '#fff' : 'var(--ink)' }} />
                        )}
                    </div>

                    <h3 className="text-xl font-black uppercase tracking-wider mb-2" style={{ color: 'var(--ink)' }}>
                        {uploading ? 'Uploading...' : 'Drop Video Here'}
                    </h3>
                    <p className="text-sm font-medium mb-6" style={{ color: 'var(--ink-muted)' }}>
                        MP4, AVI, MOV, or WebM — Max 500MB
                    </p>

                    {uploading && (
                        <div className="max-w-xs mx-auto mt-4">
                            <div className="progress-bauhaus">
                                <div className="progress-bauhaus-fill" style={{ width: `${uploadProgress}%` }} />
                            </div>
                            <p className="text-xs font-bold mt-3 uppercase tracking-widest" style={{ color: 'var(--ink-muted)' }}>
                                {uploadProgress}% Complete
                            </p>
                        </div>
                    )}

                    {error && (
                        <div className="flex items-center justify-center gap-2 mt-6 p-4 rounded-xl"
                            style={{ backgroundColor: 'var(--bauhaus-red)', border: 'var(--border-heavy)' }}>
                            <AlertCircle size={16} className="text-white flex-shrink-0" />
                            <span className="text-sm font-bold text-white">{error}</span>
                        </div>
                    )}
                </div>
            </div>

            {/* Processing Jobs */}
            {jobs.length > 0 && (
                <div className="card-bauhaus p-6">
                    <div className="flex items-center gap-3 mb-6 pb-4" style={{ borderBottom: 'var(--border-heavy)' }}>
                        <div className="w-10 h-10 rounded-full flex items-center justify-center"
                            style={{ backgroundColor: 'var(--bauhaus-blue)', border: 'var(--border-heavy)' }}>
                            <FileVideo size={18} className="text-white" />
                        </div>
                        <h3 className="text-base font-bold uppercase tracking-wider" style={{ color: 'var(--ink)' }}>
                            Processing Queue
                        </h3>
                    </div>

                    <div className="space-y-4">
                        {jobs.map((job) => (
                            <div
                                key={job.videoId}
                                className="flex items-center justify-between p-4 rounded-xl"
                                style={{ backgroundColor: 'var(--bg-cream)', border: 'var(--border-heavy)' }}
                            >
                                <div className="flex items-center gap-4">
                                    <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                                        style={{ backgroundColor: 'var(--bg-white)', border: 'var(--border-heavy)' }}>
                                        <FileVideo size={18} style={{ color: 'var(--ink-muted)' }} />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="font-bold text-sm truncate max-w-[200px] sm:max-w-md" style={{ color: 'var(--ink)' }}>
                                            {job.videoName || 'Untitled Video'}
                                        </p>
                                        <p className="text-xs truncate max-w-[200px]" style={{ color: 'var(--ink-muted)' }}>
                                            {job.videoId}
                                        </p>
                                    </div>
                                </div>

                                <div className="flex items-center gap-5">
                                    {job.status === 'processing' && job.progress !== undefined && (
                                        <div className="w-32 hidden sm:block">
                                            <div className="progress-bauhaus">
                                                <div className="progress-bauhaus-fill" style={{ width: `${job.progress}%` }} />
                                            </div>
                                            <p className="text-xs text-right mt-1 font-bold" style={{ color: 'var(--ink-muted)' }}>
                                                {job.progress}%
                                            </p>
                                        </div>
                                    )}
                                    <div className="shrink-0">
                                        {getStatusBadge(job.status)}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}

export default VideoUpload;
