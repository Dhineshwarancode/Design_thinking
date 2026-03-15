import React, { useState, useRef } from 'react';
import { Upload, FileVideo, CheckCircle, AlertCircle, Loader2, Clock } from 'lucide-react';

const API_URL = ''; // Use relative path for Vite proxy

function VideoUpload({ jobs, onUploadComplete }) {
    const [isDragging, setIsDragging] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [error, setError] = useState(null);
    const fileInputRef = useRef(null);

    const handleDragOver = (e) => {
        e.preventDefault();
        setIsDragging(true);
    };

    const handleDragLeave = () => {
        setIsDragging(false);
    };

    const handleDrop = (e) => {
        e.preventDefault();
        setIsDragging(false);
        const files = e.dataTransfer.files;
        if (files.length > 0) {
            handleFileUpload(files[0]);
        }
    };

    const handleFileSelect = (e) => {
        if (e.target.files.length > 0) {
            handleFileUpload(e.target.files[0]);
        }
    };

    const handleFileUpload = async (file) => {
        // Validate file type
        const allowedTypes = ['video/mp4', 'video/avi', 'video/x-msvideo', 'video/quicktime', 'video/webm'];
        if (!allowedTypes.includes(file.type)) {
            setError('Invalid file type. Please upload MP4, AVI, MOV, or WebM files.');
            return;
        }

        // Validate file size (500MB max)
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
                if (e.lengthComputable) {
                    setUploadProgress(Math.round((e.loaded / e.total) * 100));
                }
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
                return <span className="badge badge-warning flex items-center gap-1"><Clock size={12} /> Queued</span>;
            case 'processing':
                return <span className="badge badge-processing flex items-center gap-1"><Loader2 size={12} className="animate-spin" /> Processing</span>;
            case 'completed':
                return <span className="badge badge-success flex items-center gap-1"><CheckCircle size={12} /> Completed</span>;
            case 'error':
                return <span className="badge badge-error flex items-center gap-1"><AlertCircle size={12} /> Error</span>;
            default:
                return <span className="badge badge-info">{status}</span>;
        }
    };

    return (
        <div className="space-y-6">
            {/* Upload Area */}
            <div
                className={`
          glass rounded-2xl p-8 border-2 border-dashed transition-all duration-300 cursor-pointer
          ${isDragging ? 'border-primary bg-primary/5' : 'border-gray-300 hover:border-primary/50'}
        `}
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

                <div className="text-center">
                    <div className={`
            mx-auto w-16 h-16 rounded-full flex items-center justify-center mb-4 transition-colors
            ${isDragging ? 'bg-primary' : 'bg-gray-100'}
          `}>
                        {uploading ? (
                            <Loader2 className={`w-8 h-8 animate-spin ${isDragging ? 'text-white' : 'text-primary'}`} />
                        ) : (
                            <Upload className={`w-8 h-8 ${isDragging ? 'text-white' : 'text-primary'}`} />
                        )}
                    </div>

                    <h3 className="text-lg font-semibold text-text-dark mb-2">
                        {uploading ? 'Uploading...' : 'Drop your video here'}
                    </h3>
                    <p className="text-gray-500 text-sm mb-4">
                        or click to browse • MP4, AVI, MOV, WebM • Max 500MB
                    </p>

                    {/* Upload Progress */}
                    {uploading && (
                        <div className="max-w-xs mx-auto">
                            <div className="bg-gray-200 rounded-full h-2 overflow-hidden">
                                <div
                                    className="h-full gradient-primary progress-bar"
                                    style={{ width: `${uploadProgress}%` }}
                                />
                            </div>
                            <p className="text-sm text-gray-500 mt-2">{uploadProgress}% uploaded</p>
                        </div>
                    )}

                    {/* Error Message */}
                    {error && (
                        <div className="flex items-center justify-center gap-2 text-red-500 mt-4">
                            <AlertCircle size={16} />
                            <span className="text-sm">{error}</span>
                        </div>
                    )}
                </div>
            </div>

            {/* Processing Jobs */}
            {jobs.length > 0 && (
                <div className="glass rounded-2xl p-6 shadow-lg">
                    <h3 className="text-lg font-semibold text-text-dark mb-4 flex items-center gap-2">
                        <FileVideo size={20} className="text-primary" />
                        Processing Queue
                    </h3>

                    <div className="space-y-3">
                        {jobs.map((job) => (
                            <div
                                key={job.videoId}
                                className="flex items-center justify-between p-4 bg-gray-50 rounded-xl"
                            >
                                <div className="flex items-center gap-3">
                                    <FileVideo className="text-gray-400" size={20} />
                                    <div>
                                        <p className="font-medium text-text-dark text-sm">
                                            {job.videoName || 'Untitled Video'}
                                        </p>
                                        <p className="text-xs text-gray-500">
                                            {job.videoId?.slice(0, 8)}...
                                        </p>
                                    </div>
                                </div>

                                <div className="flex items-center gap-4">
                                    {job.status === 'processing' && job.progress !== undefined && (
                                        <div className="w-24">
                                            <div className="bg-gray-200 rounded-full h-1.5">
                                                <div
                                                    className="h-full gradient-primary rounded-full progress-bar"
                                                    style={{ width: `${job.progress}%` }}
                                                />
                                            </div>
                                            <p className="text-xs text-gray-500 text-right mt-1">{job.progress}%</p>
                                        </div>
                                    )}
                                    {getStatusBadge(job.status)}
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
