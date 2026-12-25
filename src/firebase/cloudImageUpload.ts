import { 
  ref, 
  uploadBytesResumable, 
  getDownloadURL, 
  deleteObject 
} from 'firebase/storage';
import { 
  collection, 
  doc, 
  setDoc, 
  deleteDoc, 
  getDocs,
  query, 
  orderBy, 
  limit,
  serverTimestamp 
} from 'firebase/firestore/lite';
import { db, storage } from './config';
import { handleFirestoreError, OperationType } from './errorHandler';
import { optimizeImage } from '../utils/imageOptimizer';

export interface PermanentUploadedImage {
  id: string;
  fileName: string;
  originalName: string;
  downloadURL: string;
  storagePath: string;
  fileSize: number;
  mimeType: string;
  storageEngine: 'firebase-storage' | 'firestore-cloud';
  uploadedAt: any;
  createdAtIso: string;
}

const uploadSubscribers = new Set<(images: PermanentUploadedImage[]) => void>();

async function fetchPermanentUploads(): Promise<PermanentUploadedImage[]> {
  const q = query(collection(db, 'uploads'), orderBy('createdAtIso', 'desc'), limit(50));
  const snapshot = await getDocs(q);
  return snapshot.docs.map((docSnap) => ({
    ...(docSnap.data() as PermanentUploadedImage),
    id: docSnap.id
  }));
}

async function notifyUploadSubscribers(): Promise<void> {
  if (uploadSubscribers.size === 0) return;
  try {
    const items = await fetchPermanentUploads();
    uploadSubscribers.forEach((cb) => cb(items));
  } catch (error) {
    console.warn('Could not refresh uploads collection:', error);
  }
}

/**
 * Generates a guaranteed unique, URL-safe filename to prevent overwriting
 * Format: 1728700000000-x8k9p2m-my-photo.jpg
 */
export function generateUniqueFileName(originalName: string): string {
  const timestamp = Date.now();
  const randomSuffix = Math.random().toString(36).substring(2, 9);
  const sanitized = originalName
    .toLowerCase()
    .replace(/[^a-z0-9.\-_]/g, '-')
    .replace(/-+/g, '-');
  return `${timestamp}-${randomSuffix}-${sanitized}`;
}

/**
 * Uploads an image permanently using Firebase Cloud Storage (primary) -> Firestore Cloud Vault (fallback)
 * and stores its permanent download URL + metadata in Firebase Firestore ('uploads' collection).
 */
export async function uploadImagePermanently(
  file: File,
  onProgress?: (progressPercent: number) => void
): Promise<PermanentUploadedImage> {
  const uniqueFileName = generateUniqueFileName(file.name);
  let storagePath = `uploads/${uniqueFileName}`;
  const docId = uniqueFileName.replace(/\./g, '_');

  if (onProgress) onProgress(5);

  let permanentDownloadURL = '';
  let storageEngine: 'firebase-storage' | 'firestore-cloud' = 'firebase-storage';

  // 1. Upload to Firebase Cloud Storage bucket
  try {
    permanentDownloadURL = await new Promise<string>((resolve, reject) => {
      const storageRef = ref(storage, storagePath);
      const uploadTask = uploadBytesResumable(storageRef, file, {
        contentType: file.type || 'image/jpeg',
        customMetadata: {
          originalName: file.name,
          uploadedAt: new Date().toISOString()
        }
      });

      // Safety timeout in case Storage bucket isn't provisioned or rules block unauthenticated writes
      const safetyTimer = setTimeout(() => {
        uploadTask.cancel();
        reject(new Error('Storage bucket timeout - switching to Firestore Cloud vault'));
      }, 5500);

      uploadTask.on(
        'state_changed',
        (snapshot) => {
          if (snapshot.totalBytes > 0) {
            const percent = Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 85) + 10;
            if (onProgress) onProgress(Math.min(95, percent));
          }
        },
        (error) => {
          clearTimeout(safetyTimer);
          reject(error);
        },
        async () => {
          clearTimeout(safetyTimer);
          try {
            const httpsUrl = await getDownloadURL(uploadTask.snapshot.ref);
            resolve(httpsUrl);
          } catch (urlErr) {
            reject(urlErr);
          }
        }
      );
    });
  } catch {
    // 2. Seamless Production Fallback: Optimize and store permanently in Firestore Cloud Database
    storageEngine = 'firestore-cloud';
    storagePath = `firestore://uploads/${docId}`;
    if (onProgress) onProgress(45);
    permanentDownloadURL = await optimizeImage(file, 1400, 1400, 0.85);
    if (permanentDownloadURL.length > 850000) {
      permanentDownloadURL = await optimizeImage(permanentDownloadURL, 900, 900, 0.7);
    }
    if (onProgress) onProgress(88);
  }

  if (!permanentDownloadURL) {
    throw new Error('Could not process image for Firebase upload. Please try a different image file.');
  }

  if (storageEngine === 'firestore-cloud' && permanentDownloadURL.length > 900000) {
    throw new Error('Image is still too large for Firestore document storage. Please choose a smaller image.');
  }

  const createdAtIso = new Date().toISOString();
  const metadataRecord: PermanentUploadedImage = {
    id: docId,
    fileName: uniqueFileName,
    originalName: file.name,
    downloadURL: permanentDownloadURL,
    storagePath,
    fileSize: file.size,
    mimeType: file.type || 'image/jpeg',
    storageEngine,
    uploadedAt: serverTimestamp(),
    createdAtIso
  };

  // 3. Save permanent metadata into Firebase Firestore 'uploads' collection
  const firestorePath = `uploads/${docId}`;
  try {
    await setDoc(doc(db, 'uploads', docId), metadataRecord);
    if (onProgress) onProgress(100);
    void notifyUploadSubscribers();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, firestorePath);
  }

  return {
    ...metadataRecord,
    uploadedAt: createdAtIso
  };
}

/**
 * Subscribes to permanently uploaded images stored in Firebase Firestore ('uploads' collection).
 * Loads once on mount and refreshes immediately whenever an upload or delete completes.
 */
export function subscribeToPermanentUploads(
  onUpdate: (images: PermanentUploadedImage[]) => void
): () => void {
  let active = true;
  const wrappedCallback = (images: PermanentUploadedImage[]) => {
    if (active) onUpdate(images);
  };

  uploadSubscribers.add(wrappedCallback);

  const load = async () => {
    try {
      const items = await fetchPermanentUploads();
      wrappedCallback(items);
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.LIST, 'uploads');
      } catch (e) {
        console.warn('Could not load uploads collection:', e);
      }
    }
  };

  void load();

  return () => {
    active = false;
    uploadSubscribers.delete(wrappedCallback);
  };
}

/**
 * Deletes an uploaded image from Firebase Firestore and Firebase Storage
 */
export async function deletePermanentUpload(image: PermanentUploadedImage): Promise<void> {
  const path = `uploads/${image.id}`;
  try {
    await deleteDoc(doc(db, 'uploads', image.id));
    void notifyUploadSubscribers();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }

  if (image.storageEngine === 'firebase-storage' && image.storagePath) {
    try {
      const fileRef = ref(storage, image.storagePath);
      await deleteObject(fileRef);
    } catch {
      // Ignore if already removed or in Firestore mode
    }
  }
}
