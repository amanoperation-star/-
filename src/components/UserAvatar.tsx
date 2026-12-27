import React, { useState, useEffect } from 'react';

export const isAvatarImageUrl = (avatar?: string): boolean => {
  if (!avatar || typeof avatar !== 'string') return false;
  const trimmed = avatar.trim();
  return (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('/')
  );
};

interface UserAvatarProps {
  avatar?: string;
  name?: string;
  className?: string;
  imgClassName?: string;
  fallbackText?: string;
}

export const UserAvatar: React.FC<UserAvatarProps> = ({
  avatar,
  name,
  className = '',
  imgClassName = 'w-full h-full object-cover',
  fallbackText,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [avatar]);

  const trimmed = (avatar || '').trim();
  const isImage = isAvatarImageUrl(trimmed) && !imgFailed;
  const initial = (fallbackText || (name || '').trim().charAt(0) || (trimmed && !isAvatarImageUrl(trimmed) ? trimmed.slice(0, 2) : '') || 'م');

  return (
    <span className={`overflow-hidden shrink-0 ${className}`}>
      {isImage ? (
        <img
          src={trimmed}
          alt={name || 'صورة الموظف'}
          className={imgClassName}
          onError={() => setImgFailed(true)}
        />
      ) : (
        initial
      )}
    </span>
  );
};

/**
 * Resize/compress an image file to a small square-friendly DataURL (max 256px)
 * so fallback local storage stays light and fast when cloud storage is unavailable.
 */
export const compressAvatarToDataUrl = (file: File, maxSize = 256): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('تعذر قراءة ملف الصورة'));
    reader.onload = () => {
      const src = reader.result as string;
      const img = new Image();
      img.onerror = () => resolve(src);
      img.onload = () => {
        try {
          const scale = Math.min(1, maxSize / Math.max(img.width || maxSize, img.height || maxSize));
          const w = Math.max(1, Math.round((img.width || maxSize) * scale));
          const h = Math.max(1, Math.round((img.height || maxSize) * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(src);
            return;
          }
          ctx.drawImage(img, 0, 0, w, h);
          const out = canvas.toDataURL('image/jpeg', 0.82);
          resolve(out || src);
        } catch {
          resolve(src);
        }
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
