import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  Image,
  ScrollView,
  StyleSheet,
  Platform,
} from 'react-native';
import { resolveImageUrl } from '../../services/api';
import { getStoredAdminToken, getStoredSuperAdminToken } from '../services/adminApi';

export interface PlayerDocumentItem {
  key: string;
  label: string;
  uri: string;
}

const toDisplayUri = (raw: any): string => {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  return trimmed.startsWith('data:') ? trimmed : (resolveImageUrl(trimmed) || trimmed);
};

/**
 * Fetches protected /uploads/ URLs with the Admin Bearer token on web so
 * unverified player photos still render inside the Admin Console.
 */
const useAuthenticatedImageUri = (uri?: string | null): string | undefined => {
  const [resolved, setResolved] = useState<string | undefined>(uri || undefined);

  useEffect(() => {
    if (!uri) {
      setResolved(undefined);
      return;
    }
    if (Platform.OS !== 'web' || uri.startsWith('data:') || uri.startsWith('blob:') || !uri.includes('/uploads/')) {
      setResolved(uri);
      return;
    }

    const token = getStoredAdminToken() || getStoredSuperAdminToken();
    if (!token) {
      setResolved(uri);
      return;
    }

    let active = true;
    let objectUrl: string | null = null;

    fetch(uri, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.blob();
      })
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setResolved(objectUrl);
      })
      .catch(() => {
        if (active) setResolved(uri);
      });

    return () => {
      active = false;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [uri]);

  return resolved;
};

const AuthenticatedImage: React.FC<{
  uri: string;
  style: any;
  resizeMode?: 'cover' | 'contain';
}> = ({ uri, style, resizeMode = 'cover' }) => {
  const displayUri = useAuthenticatedImageUri(uri);
  if (!displayUri) return <View style={style} />;
  return <Image source={{ uri: displayUri }} style={style} resizeMode={resizeMode} />;
};

/**
 * Extracts all uploaded registration images from a Player User record or Approval item.
 */
export function extractPlayerDocuments(record: any): PlayerDocumentItem[] {
  if (!record) return [];
  const pd = record.player_details || record.details || {};
  const candidates: Array<{ key: string; label: string; raw: any }> = [
    {
      key: 'passport',
      label: 'Passport Photo',
      raw: record.photo || record.image_path || pd.photo || pd.image_path,
    },
    {
      key: 'aadhaar',
      label: 'Aadhaar Card',
      raw: pd.aadhaar_card_image || record.aadhaar_card_image,
    },
    {
      key: 'bonafide',
      label: 'Bonafide Certificate',
      raw: pd.bonafide_certificate_image || record.bonafide_certificate_image,
    },
    {
      key: 'offer',
      label: 'Offer Letter',
      raw: pd.offer_letter_image || record.offer_letter_image,
    },
  ];

  return candidates
    .map((c) => ({ key: c.key, label: c.label, uri: toDisplayUri(c.raw) }))
    .filter((d) => Boolean(d.uri));
}

interface FullscreenLightboxProps {
  visible: boolean;
  title?: string;
  uri?: string | null;
  onClose: () => void;
}

/**
 * Full-screen ("big screen") image lightbox with a prominent X close button.
 */
export const FullscreenImageLightbox: React.FC<FullscreenLightboxProps> = ({
  visible,
  title,
  uri,
  onClose,
}) => {
  if (!visible || !uri) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.lightboxOverlay}>
        <View style={styles.lightboxTopBar}>
          <Text style={styles.lightboxTitle} numberOfLines={1}>
            {title || 'Uploaded Document'}
          </Text>
          <TouchableOpacity
            onPress={onClose}
            style={styles.lightboxCloseBtn}
            accessibilityLabel="Close full screen image"
            activeOpacity={0.8}
          >
            <Text style={styles.lightboxCloseText}>✕</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.lightboxImageWrap}>
          <AuthenticatedImage
            uri={uri}
            style={styles.lightboxImage}
            resizeMode="contain"
          />
        </View>
      </View>
    </Modal>
  );
};

interface PlayerDocumentsModalProps {
  visible: boolean;
  playerName: string;
  documents: PlayerDocumentItem[];
  onClose: () => void;
}

/**
 * Modal displaying all uploaded images for a registered player.
 * Clicking any image opens it in the full-screen lightbox.
 */
export const PlayerDocumentsModal: React.FC<PlayerDocumentsModalProps> = ({
  visible,
  playerName,
  documents,
  onClose,
}) => {
  const [fullscreenDoc, setFullscreenDoc] = useState<PlayerDocumentItem | null>(null);

  if (!visible) return null;

  return (
    <>
      <Modal
        visible={visible}
        transparent
        animationType="fade"
        onRequestClose={onClose}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text style={styles.modalTitle} numberOfLines={1}>
                  Uploaded Documents — {playerName || 'Player'}
                </Text>
                <Text style={styles.modalSubtitle}>
                  Click any image to view in full screen ({documents.length} uploaded)
                </Text>
              </View>
              <TouchableOpacity
                onPress={onClose}
                style={styles.modalCloseBtn}
                accessibilityLabel="Close documents modal"
              >
                <Text style={styles.modalCloseText}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.modalBody}>
              {documents.length === 0 ? (
                <View style={styles.emptyBox}>
                  <Text style={styles.emptyTitle}>No Uploaded Images Found</Text>
                  <Text style={styles.emptyDesc}>
                    This player did not upload any document images during registration.
                  </Text>
                </View>
              ) : (
                <View style={styles.grid}>
                  {documents.map((doc) => (
                    <TouchableOpacity
                      key={doc.key}
                      activeOpacity={0.85}
                      onPress={() => setFullscreenDoc(doc)}
                      style={styles.docCard}
                    >
                      <AuthenticatedImage
                        uri={doc.uri}
                        style={styles.docThumb}
                        resizeMode="cover"
                      />
                      <Text style={styles.docLabel} numberOfLines={1}>
                        {doc.label}
                      </Text>
                      <Text style={styles.docHint}>Click to enlarge</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </ScrollView>

            <View style={styles.modalFooter}>
              <TouchableOpacity style={styles.footerCloseBtn} onPress={onClose}>
                <Text style={styles.footerCloseText}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <FullscreenImageLightbox
        visible={Boolean(fullscreenDoc)}
        title={fullscreenDoc ? `${playerName} — ${fullscreenDoc.label}` : undefined}
        uri={fullscreenDoc?.uri}
        onClose={() => setFullscreenDoc(null)}
      />
    </>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 720,
    maxHeight: '85%',
    backgroundColor: '#ffffff',
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    backgroundColor: '#0f2452',
  },
  modalTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#ffffff',
  },
  modalSubtitle: {
    fontSize: 11.5,
    color: '#cbd5e1',
    marginTop: 2,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCloseText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#facc15',
  },
  modalBody: {
    padding: 18,
  },
  emptyBox: {
    paddingVertical: 32,
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#334155',
  },
  emptyDesc: {
    fontSize: 12.5,
    color: '#64748b',
    textAlign: 'center',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
  },
  docCard: {
    width: 190,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    padding: 10,
    alignItems: 'center',
    gap: 6,
    ...(Platform.OS === 'web' ? { cursor: 'pointer' } as any : {}),
  },
  docThumb: {
    width: 168,
    height: 128,
    borderRadius: 6,
    backgroundColor: '#e2e8f0',
  },
  docLabel: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#0f172a',
    textAlign: 'center',
  },
  docHint: {
    fontSize: 11,
    fontWeight: '700',
    color: '#2563eb',
  },
  modalFooter: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  footerCloseBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 6,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  footerCloseText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  lightboxOverlay: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.94)',
    justifyContent: 'space-between',
  },
  lightboxTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    backgroundColor: 'rgba(15, 23, 42, 0.9)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(148, 163, 184, 0.2)',
  },
  lightboxTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: '800',
    color: '#f8fafc',
    paddingRight: 16,
  },
  lightboxCloseBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#ef4444',
    alignItems: 'center',
    justifyContent: 'center',
    ...(Platform.OS === 'web' ? { cursor: 'pointer' } as any : {}),
  },
  lightboxCloseText: {
    fontSize: 18,
    fontWeight: '900',
    color: '#ffffff',
    lineHeight: 20,
  },
  lightboxImageWrap: {
    flex: 1,
    padding: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lightboxImage: {
    width: '100%',
    height: '100%',
  },
});

export default PlayerDocumentsModal;
