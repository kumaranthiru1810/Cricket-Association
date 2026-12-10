import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  Image,
  Platform
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { adminApi } from '../services/adminApi';
import { resolveImageUrl } from '../../services/api';
import { DEFAULT_CFVD_PAGES, CfvdPagesConfig } from '../../constants/cfvdPages';
import { PassportPhotoCropperModal } from '../../components/common/PassportPhotoCropperModal';

interface Props {
  isMobile: boolean;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

type CfvdSubTab = 'about' | 'ourStory' | 'officeBearers' | 'apexCouncil';

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const ALLOWED_IMAGE_EXT_RE = /\.(jpe?g|png|webp)$/i;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const isValidPersonName = (val: string) => /^[A-Za-z\s.'-]+$/.test(String(val || '').trim());

export default function CfvdPagesSettingsCard({ isMobile, showToast }: Props) {
  const [expanded, setExpanded] = useState(false);
  const [activeSubTab, setActiveSubTab] = useState<CfvdSubTab>('officeBearers');
  const [saving, setSaving] = useState(false);
  const [pages, setPages] = useState<CfvdPagesConfig>(DEFAULT_CFVD_PAGES);
  const [portraitCropCallback, setPortraitCropCallback] = useState<((val: string) => void) | null>(null);

  useEffect(() => {
    adminApi
      .getCfvdPages()
      .then((res: any) => {
        if (res?.success && res?.pages) {
          setPages({
            about: { ...DEFAULT_CFVD_PAGES.about, ...(res.pages.about || {}) },
            ourStory: { ...DEFAULT_CFVD_PAGES.ourStory, ...(res.pages.ourStory || {}) },
            officeBearers: { ...DEFAULT_CFVD_PAGES.officeBearers, ...(res.pages.officeBearers || {}) },
            apexCouncil: { ...DEFAULT_CFVD_PAGES.apexCouncil, ...(res.pages.apexCouncil || {}) }
          });
        }
      })
      .catch(() => {});
  }, []);

  const renderPhotoUploadField = (
    label: string,
    value: string,
    onChange: (val: string) => void,
    usePortraitCropper = false
  ) => {
    const displayUri = value ? (value.startsWith('data:') ? value : (resolveImageUrl(value) || value)) : '';
    return (
      <View style={{ marginBottom: 6 }}>
        <Text style={styles.label}>{label}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          {usePortraitCropper ? (
            <TouchableOpacity
              onPress={() => setPortraitCropCallback(() => onChange)}
              style={{ backgroundColor: '#1e3a8a', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 7 }}
            >
              <Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>
                📸 {value ? 'Change Photo' : 'Upload Photo'}
              </Text>
            </TouchableOpacity>
          ) : Platform.OS === 'web' ? (
            <label
              style={{
                backgroundColor: '#1e3a8a',
                color: '#ffffff',
                padding: '7px 12px',
                borderRadius: 7,
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              📸 {value ? 'Change Photo' : 'Upload Photo'}
              <input
                type="file"
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                style={{ display: 'none' }}
                onChange={(e: any) => {
                  const file = e.target?.files?.[0];
                  if (!file) return;
                  const mime = String(file.type || '').toLowerCase();
                  const fileName = String(file.name || '');
                  if (!ALLOWED_IMAGE_MIMES.has(mime) && !ALLOWED_IMAGE_EXT_RE.test(fileName)) {
                    showToast('Invalid image format. Only JPG, PNG, or WEBP images are allowed.', 'error');
                    e.target.value = '';
                    return;
                  }
                  if (file.size && file.size > MAX_IMAGE_BYTES) {
                    showToast('Image is too large. Maximum allowed size is 5 MB.', 'error');
                    e.target.value = '';
                    return;
                  }
                  const reader = new FileReader();
                  reader.onload = () => {
                    if (typeof reader.result === 'string') {
                      onChange(reader.result);
                    }
                  };
                  reader.readAsDataURL(file);
                  e.target.value = '';
                }}
              />
            </label>
          ) : (
            <TouchableOpacity
              onPress={async () => {
                const res = await ImagePicker.launchImageLibraryAsync({
                  mediaTypes: ImagePicker.MediaTypeOptions.Images,
                  quality: 0.7,
                  base64: true
                });
                if (!res.canceled && res.assets?.[0]) {
                  const asset = res.assets[0];
                  const mime = String((asset as any).mimeType || '').toLowerCase();
                  const uriName = String(asset.fileName || asset.uri || '');
                  if (mime && !ALLOWED_IMAGE_MIMES.has(mime) && !ALLOWED_IMAGE_EXT_RE.test(uriName)) {
                    showToast('Invalid image format. Only JPG, PNG, or WEBP images are allowed.', 'error');
                    return;
                  }
                  const outMime = mime && ALLOWED_IMAGE_MIMES.has(mime) ? mime : 'image/jpeg';
                  onChange(asset.base64 ? `data:${outMime};base64,${asset.base64}` : asset.uri);
                }
              }}
              style={{ backgroundColor: '#1e3a8a', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 7 }}
            >
              <Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>
                📸 {value ? 'Change Photo' : 'Upload Photo'}
              </Text>
            </TouchableOpacity>
          )}
          {Boolean(displayUri) && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Image
                  source={{ uri: displayUri }}
                  style={
                    usePortraitCropper
                      ? { width: 54, height: 70, borderRadius: 6, borderWidth: 1, borderColor: '#cbd5e1', backgroundColor: '#e2e8f0' }
                      : { width: 60, height: 44, borderRadius: 6, borderWidth: 1, borderColor: '#cbd5e1', backgroundColor: '#e2e8f0' }
                  }
                  resizeMode="cover"
                />
                <TouchableOpacity
                  onPress={() => onChange('')}
                  style={{ backgroundColor: '#fee2e2', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 }}
                >
                  <Text style={{ fontSize: 11, fontWeight: '700', color: '#dc2626' }}>Remove</Text>
                </TouchableOpacity>
              </View>
            )}
        </View>
        <Text style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>
          {usePortraitCropper
            ? 'Portrait Crop: 600×770 px (7:9) • Allowed: JPG, PNG, WEBP • Max 5 MB'
            : 'Allowed formats: JPG, PNG, WEBP • Max 5 MB'}
        </Text>
      </View>
    );
  };

  const handleSave = async () => {
    for (let i = 0; i < pages.officeBearers.members.length; i++) {
      const member = pages.officeBearers.members[i];
      if (!member.name.trim()) {
        showToast(`Office Bearer #${i + 1}: Full Name is required.`, 'error');
        return;
      }
      if (!isValidPersonName(member.name)) {
        showToast(`Office Bearer #${i + 1}: Full Name can only contain letters, spaces, dots (.), and hyphens (-).`, 'error');
        return;
      }
    }
    for (let i = 0; i < pages.apexCouncil.members.length; i++) {
      const member = pages.apexCouncil.members[i];
      if (!member.name.trim()) {
        showToast(`Apex Council Member #${i + 1}: Member Name is required.`, 'error');
        return;
      }
      if (!isValidPersonName(member.name)) {
        showToast(`Apex Council Member #${i + 1}: Member Name can only contain letters, spaces, dots (.), and hyphens (-).`, 'error');
        return;
      }
    }
    setSaving(true);
    try {
      const res = await adminApi.updateCfvdPages(pages);
      if (res?.success) {
        if (res.pages) setPages(res.pages);
        showToast('CFVD Pages saved to database successfully.', 'success');
      } else {
        showToast(res?.error || 'Failed to save CFVD Pages.', 'error');
      }
    } catch (err: any) {
      showToast(err?.message || 'Failed to save CFVD Pages.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleMoveOfficeBearer = async (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= pages.officeBearers.members.length || fromIdx === toIdx) return;
    const reordered = [...pages.officeBearers.members];
    const [moved] = reordered.splice(fromIdx, 1);
    reordered.splice(toIdx, 0, moved);
    const withPositions = reordered.map((member, i) => ({ ...member, position: i + 1 }));
    const nextPages: CfvdPagesConfig = {
      ...pages,
      officeBearers: {
        ...pages.officeBearers,
        members: withPositions
      }
    };
    setPages(nextPages);
    setSaving(true);
    try {
      const res = await adminApi.updateCfvdPages(nextPages);
      if (res?.success) {
        if (res.pages) setPages(res.pages);
        showToast(`Office Bearer position updated to #${toIdx + 1} and saved to database.`, 'success');
      } else {
        showToast(res?.error || 'Failed to save position to database.', 'error');
      }
    } catch (err: any) {
      showToast(err?.message || 'Failed to save position to database.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.card}>
      <TouchableOpacity
        activeOpacity={0.75}
        onPress={() => setExpanded((prev) => !prev)}
        style={styles.headerBtn}
      >
        <View style={{ flex: 1, marginRight: 12 }}>
          <View style={styles.titleRow}>
            <Ionicons name="layers-outline" size={16} color="#0f172a" />
            <Text style={styles.cardTitle}>CFVD Pages (About, Story, Office Bearers, Apex Council)</Text>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>DATABASE SYNCED</Text>
            </View>
          </View>
          <Text style={styles.cardSubtitle}>
            Edit content, portraits, and images for all CFVD dropdown pages
          </Text>
        </View>
        <Text style={styles.chevron}>{expanded ? '▲' : '▼'}</Text>
      </TouchableOpacity>

      {expanded && (
        <View style={styles.body}>
          {/* Sub-tabs */}
          <View style={styles.tabsRow}>
            {(
              [
                { key: 'officeBearers', label: 'Office Bearers' },
                { key: 'about', label: 'About' },
                { key: 'ourStory', label: 'Our Story' },
                { key: 'apexCouncil', label: 'Apex Council' }
              ] as const
            ).map((t) => {
              const active = activeSubTab === t.key;
              return (
                <TouchableOpacity
                  key={t.key}
                  onPress={() => setActiveSubTab(t.key)}
                  style={[styles.tabPill, active && styles.tabPillActive]}
                >
                  <Text style={[styles.tabText, active && styles.tabTextActive]}>{t.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* OFFICE BEARERS TAB */}
          {activeSubTab === 'officeBearers' && (
            <View style={styles.section}>
              <View style={[styles.rowBetween, isMobile && { flexDirection: 'column', alignItems: 'flex-start' }]}>
                <Text style={styles.sectionHeading}>Office Bearers (TNCA 3-Column Portrait Grid)</Text>
                <TouchableOpacity
                  onPress={() =>
                    setPages((prev) => ({
                      ...prev,
                      officeBearers: {
                        ...prev.officeBearers,
                        members: [
                          ...prev.officeBearers.members,
                          { name: '', designation: '', photoUrl: '' }
                        ]
                      }
                    }))
                  }
                  style={styles.addBtn}
                >
                  <Text style={styles.addBtnText}>+ Add Member</Text>
                </TouchableOpacity>
              </View>

              {pages.officeBearers.members.map((m, idx) => (
                <View key={`ob-${idx}`} style={styles.itemBox}>
                  <View
                    style={[
                      styles.rowBetween,
                      {
                        flexWrap: 'wrap',
                        gap: 8,
                        marginBottom: 8,
                        paddingBottom: 8,
                        borderBottomWidth: 1,
                        borderBottomColor: '#e2e8f0'
                      },
                      isMobile && { flexDirection: 'column', alignItems: 'flex-start' }
                    ]}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, maxWidth: '100%' }}>
                      <View style={{ backgroundColor: '#1e3a8a', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6 }}>
                        <Text style={{ color: '#ffffff', fontSize: 11, fontWeight: '800' }}>
                          Position #{idx + 1}
                        </Text>
                      </View>
                      <Text style={{ fontSize: 11, color: '#64748b', fontWeight: '600', flexShrink: 1 }}>
                        Change display order (saved to DB)
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                      <TouchableOpacity
                        disabled={idx === 0 || saving}
                        onPress={() => handleMoveOfficeBearer(idx, idx - 1)}
                        style={{
                          paddingHorizontal: 10,
                          paddingVertical: 5,
                          borderRadius: 6,
                          backgroundColor: idx === 0 ? '#f1f5f9' : '#e0f2fe',
                          borderWidth: 1,
                          borderColor: idx === 0 ? '#e2e8f0' : '#7dd3fc',
                          opacity: idx === 0 ? 0.5 : 1
                        }}
                      >
                        <Text style={{ fontSize: 11.5, fontWeight: '800', color: idx === 0 ? '#94a3b8' : '#0369a1' }}>
                          ↑ Move Up
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        disabled={idx === pages.officeBearers.members.length - 1 || saving}
                        onPress={() => handleMoveOfficeBearer(idx, idx + 1)}
                        style={{
                          paddingHorizontal: 10,
                          paddingVertical: 5,
                          borderRadius: 6,
                          backgroundColor: idx === pages.officeBearers.members.length - 1 ? '#f1f5f9' : '#e0f2fe',
                          borderWidth: 1,
                          borderColor: idx === pages.officeBearers.members.length - 1 ? '#e2e8f0' : '#7dd3fc',
                          opacity: idx === pages.officeBearers.members.length - 1 ? 0.5 : 1
                        }}
                      >
                        <Text style={{ fontSize: 11.5, fontWeight: '800', color: idx === pages.officeBearers.members.length - 1 ? '#94a3b8' : '#0369a1' }}>
                          ↓ Move Down
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                  <View style={[styles.flexRow, isMobile && { flexDirection: 'column' }]}>
                    <View style={[styles.flex1, { minWidth: 0 }]}>
                      <Text style={styles.label}>Full Name</Text>
                      <TextInput
                        value={m.name}
                        onChangeText={(val) =>
                          setPages((prev) => {
                            const next = [...prev.officeBearers.members];
                            next[idx] = { ...next[idx], name: val };
                            return { ...prev, officeBearers: { ...prev.officeBearers, members: next } };
                          })
                        }
                        placeholder="e.g. Shri P. Mohanraj"
                        placeholderTextColor="#94a3b8"
                        style={[
                          styles.input,
                          m.name.trim().length > 0 && !isValidPersonName(m.name) && { borderColor: '#dc2626' }
                        ]}
                      />
                      {m.name.trim().length > 0 && !isValidPersonName(m.name) && (
                        <Text style={{ fontSize: 11, color: '#dc2626', fontWeight: '600', marginTop: 3 }}>
                          Only letters, spaces, dots (.), and hyphens (-) are allowed.
                        </Text>
                      )}
                    </View>
                    <View style={[styles.flex1, { minWidth: 0 }]}>
                      <Text style={styles.label}>Designation (Uppercase)</Text>
                      <TextInput
                        value={m.designation}
                        onChangeText={(val) =>
                          setPages((prev) => {
                            const next = [...prev.officeBearers.members];
                            next[idx] = { ...next[idx], designation: val };
                            return { ...prev, officeBearers: { ...prev.officeBearers, members: next } };
                          })
                        }
                        placeholder="e.g. PRESIDENT / SECRETARY"
                        placeholderTextColor="#94a3b8"
                        style={styles.input}
                      />
                    </View>
                  </View>

                  <View style={[styles.flexRow, { flexWrap: 'wrap', alignItems: isMobile ? 'stretch' : 'flex-end' }, isMobile && { flexDirection: 'column', gap: 8 }]}>
                    <View style={[styles.flex1, { minWidth: 0 }]}>
                      {renderPhotoUploadField(
                        'Portrait Photo',
                        m.photoUrl || '',
                        (val) =>
                          setPages((prev) => {
                            const next = [...prev.officeBearers.members];
                            next[idx] = { ...next[idx], photoUrl: val };
                            return { ...prev, officeBearers: { ...prev.officeBearers, members: next } };
                          }),
                        true
                      )}
                    </View>
                    <TouchableOpacity
                      onPress={() =>
                        setPages((prev) => ({
                          ...prev,
                          officeBearers: {
                            ...prev.officeBearers,
                            members: prev.officeBearers.members.filter((_, i) => i !== idx)
                          }
                        }))
                      }
                      style={[styles.deleteBtn, { alignSelf: 'flex-end' }]}
                    >
                      <Text style={styles.deleteBtnText}>Remove Member</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </View>
          )}

          {/* ABOUT TAB */}
          {activeSubTab === 'about' && (
            <View style={styles.section}>
              <Text style={styles.label}>Page Title</Text>
              <TextInput
                value={pages.about.title}
                onChangeText={(val) => setPages((p) => ({ ...p, about: { ...p.about, title: val } }))}
                style={styles.input}
              />
              <Text style={styles.label}>Subtitle</Text>
              <TextInput
                value={pages.about.subtitle}
                onChangeText={(val) => setPages((p) => ({ ...p, about: { ...p.about, subtitle: val } }))}
                style={styles.input}
              />
              {renderPhotoUploadField('Banner Photo (optional)', pages.about.imageUrl || '', (val) =>
                setPages((p) => ({ ...p, about: { ...p.about, imageUrl: val } }))
              )}
              <Text style={styles.label}>Overview Text</Text>
              <TextInput
                value={pages.about.overviewText}
                onChangeText={(val) => setPages((p) => ({ ...p, about: { ...p.about, overviewText: val } }))}
                multiline
                numberOfLines={4}
                textAlignVertical="top"
                style={[styles.input, styles.textArea]}
              />

              <View style={styles.rowBetween}>
                <Text style={styles.sectionHeading}>Highlight Cards</Text>
                <TouchableOpacity
                  onPress={() =>
                    setPages((p) => ({
                      ...p,
                      about: {
                        ...p.about,
                        cards: [...p.about.cards, { badge: 'NEW', title: '', body: '', imageUrl: '' }]
                      }
                    }))
                  }
                  style={styles.addBtn}
                >
                  <Text style={styles.addBtnText}>+ Add Card</Text>
                </TouchableOpacity>
              </View>

              {pages.about.cards.map((c, idx) => (
                <View key={`ab-${idx}`} style={styles.itemBox}>
                  <View style={[styles.flexRow, isMobile && { flexDirection: 'column' }]}>
                    <View style={styles.flex1}>
                      <Text style={styles.label}>Badge</Text>
                      <TextInput
                        value={c.badge}
                        onChangeText={(val) =>
                          setPages((p) => {
                            const next = [...p.about.cards];
                            next[idx] = { ...next[idx], badge: val };
                            return { ...p, about: { ...p.about, cards: next } };
                          })
                        }
                        style={styles.input}
                      />
                    </View>
                    <View style={styles.flex1}>
                      <Text style={styles.label}>Title</Text>
                      <TextInput
                        value={c.title}
                        onChangeText={(val) =>
                          setPages((p) => {
                            const next = [...p.about.cards];
                            next[idx] = { ...next[idx], title: val };
                            return { ...p, about: { ...p.about, cards: next } };
                          })
                        }
                        style={styles.input}
                      />
                    </View>
                  </View>
                  {renderPhotoUploadField('Card Photo (optional)', c.imageUrl || '', (val) =>
                    setPages((p) => {
                      const next = [...p.about.cards];
                      next[idx] = { ...next[idx], imageUrl: val };
                      return { ...p, about: { ...p.about, cards: next } };
                    })
                  )}
                  <Text style={styles.label}>Body</Text>
                  <TextInput
                    value={c.body}
                    onChangeText={(val) =>
                      setPages((p) => {
                        const next = [...p.about.cards];
                        next[idx] = { ...next[idx], body: val };
                        return { ...p, about: { ...p.about, cards: next } };
                      })
                    }
                    multiline
                    numberOfLines={2}
                    textAlignVertical="top"
                    style={[styles.input, { minHeight: 56 }]}
                  />
                  <TouchableOpacity
                    onPress={() =>
                      setPages((p) => ({
                        ...p,
                        about: { ...p.about, cards: p.about.cards.filter((_, i) => i !== idx) }
                      }))
                    }
                    style={[styles.deleteBtn, { alignSelf: 'flex-end' }]}
                  >
                    <Text style={styles.deleteBtnText}>Remove Card</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          )}

          {/* OUR STORY TAB */}
          {activeSubTab === 'ourStory' && (
            <View style={styles.section}>
              <Text style={styles.label}>Page Title</Text>
              <TextInput
                value={pages.ourStory.title}
                onChangeText={(val) => setPages((p) => ({ ...p, ourStory: { ...p.ourStory, title: val } }))}
                style={styles.input}
              />
              <Text style={styles.label}>Subtitle</Text>
              <TextInput
                value={pages.ourStory.subtitle}
                onChangeText={(val) => setPages((p) => ({ ...p, ourStory: { ...p.ourStory, subtitle: val } }))}
                style={styles.input}
              />
              {renderPhotoUploadField('Banner Photo (optional)', pages.ourStory.imageUrl || '', (val) =>
                setPages((p) => ({ ...p, ourStory: { ...p.ourStory, imageUrl: val } }))
              )}
              <Text style={styles.label}>Our Journey Text</Text>
              <TextInput
                value={pages.ourStory.overviewText}
                onChangeText={(val) => setPages((p) => ({ ...p, ourStory: { ...p.ourStory, overviewText: val } }))}
                multiline
                numberOfLines={4}
                textAlignVertical="top"
                style={[styles.input, styles.textArea]}
              />

              <View style={styles.rowBetween}>
                <Text style={styles.sectionHeading}>Milestones</Text>
                <TouchableOpacity
                  onPress={() =>
                    setPages((p) => ({
                      ...p,
                      ourStory: {
                        ...p.ourStory,
                        milestones: [
                          ...p.ourStory.milestones,
                          { era: 'MILESTONE', title: '', description: '', imageUrl: '' }
                        ]
                      }
                    }))
                  }
                  style={styles.addBtn}
                >
                  <Text style={styles.addBtnText}>+ Add Milestone</Text>
                </TouchableOpacity>
              </View>

              {pages.ourStory.milestones.map((m, idx) => (
                <View key={`ms-${idx}`} style={styles.itemBox}>
                  <View style={[styles.flexRow, isMobile && { flexDirection: 'column' }]}>
                    <View style={styles.flex1}>
                      <Text style={styles.label}>Era / Year</Text>
                      <TextInput
                        value={m.era}
                        onChangeText={(val) =>
                          setPages((p) => {
                            const next = [...p.ourStory.milestones];
                            next[idx] = { ...next[idx], era: val };
                            return { ...p, ourStory: { ...p.ourStory, milestones: next } };
                          })
                        }
                        style={styles.input}
                      />
                    </View>
                    <View style={styles.flex1}>
                      <Text style={styles.label}>Title</Text>
                      <TextInput
                        value={m.title}
                        onChangeText={(val) =>
                          setPages((p) => {
                            const next = [...p.ourStory.milestones];
                            next[idx] = { ...next[idx], title: val };
                            return { ...p, ourStory: { ...p.ourStory, milestones: next } };
                          })
                        }
                        style={styles.input}
                      />
                    </View>
                  </View>
                  {renderPhotoUploadField('Milestone Photo (optional)', m.imageUrl || '', (val) =>
                    setPages((p) => {
                      const next = [...p.ourStory.milestones];
                      next[idx] = { ...next[idx], imageUrl: val };
                      return { ...p, ourStory: { ...p.ourStory, milestones: next } };
                    })
                  )}
                  <Text style={styles.label}>Description</Text>
                  <TextInput
                    value={m.description}
                    onChangeText={(val) =>
                      setPages((p) => {
                        const next = [...p.ourStory.milestones];
                        next[idx] = { ...next[idx], description: val };
                        return { ...p, ourStory: { ...p.ourStory, milestones: next } };
                      })
                    }
                    multiline
                    numberOfLines={2}
                    textAlignVertical="top"
                    style={[styles.input, { minHeight: 56 }]}
                  />
                  <TouchableOpacity
                    onPress={() =>
                      setPages((p) => ({
                        ...p,
                        ourStory: { ...p.ourStory, milestones: p.ourStory.milestones.filter((_, i) => i !== idx) }
                      }))
                    }
                    style={[styles.deleteBtn, { alignSelf: 'flex-end' }]}
                  >
                    <Text style={styles.deleteBtnText}>Remove Milestone</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          )}

          {/* APEX COUNCIL TAB */}
          {activeSubTab === 'apexCouncil' && (
            <View style={styles.section}>
              <Text style={styles.label}>Page Title</Text>
              <TextInput
                value={pages.apexCouncil.title}
                onChangeText={(val) => setPages((p) => ({ ...p, apexCouncil: { ...p.apexCouncil, title: val } }))}
                style={styles.input}
              />
              <Text style={styles.label}>Subtitle</Text>
              <TextInput
                value={pages.apexCouncil.subtitle}
                onChangeText={(val) => setPages((p) => ({ ...p, apexCouncil: { ...p.apexCouncil, subtitle: val } }))}
                style={styles.input}
              />
              {renderPhotoUploadField('Banner Photo (optional)', pages.apexCouncil.imageUrl || '', (val) =>
                setPages((p) => ({ ...p, apexCouncil: { ...p.apexCouncil, imageUrl: val } }))
              )}
              <Text style={styles.label}>Mandate Overview</Text>
              <TextInput
                value={pages.apexCouncil.overviewText}
                onChangeText={(val) => setPages((p) => ({ ...p, apexCouncil: { ...p.apexCouncil, overviewText: val } }))}
                multiline
                numberOfLines={4}
                textAlignVertical="top"
                style={[styles.input, styles.textArea]}
              />

              <View style={styles.rowBetween}>
                <Text style={styles.sectionHeading}>Apex Council Members (with Photos)</Text>
                <TouchableOpacity
                  onPress={() =>
                    setPages((p) => ({
                      ...p,
                      apexCouncil: {
                        ...p.apexCouncil,
                        members: [...p.apexCouncil.members, { name: '', designation: '', photoUrl: '' }]
                      }
                    }))
                  }
                  style={styles.addBtn}
                >
                  <Text style={styles.addBtnText}>+ Add Member</Text>
                </TouchableOpacity>
              </View>

              {pages.apexCouncil.members.map((m, idx) => (
                <View key={`ac-${idx}`} style={styles.itemBox}>
                  <View style={[styles.flexRow, isMobile && { flexDirection: 'column' }]}>
                    <View style={[styles.flex1, { minWidth: 0 }]}>
                      <Text style={styles.label}>Member Name</Text>
                      <TextInput
                        value={m.name}
                        onChangeText={(val) =>
                          setPages((p) => {
                            const next = [...p.apexCouncil.members];
                            next[idx] = { ...next[idx], name: val };
                            return { ...p, apexCouncil: { ...p.apexCouncil, members: next } };
                          })
                        }
                        style={[
                          styles.input,
                          m.name.trim().length > 0 && !isValidPersonName(m.name) && { borderColor: '#dc2626' }
                        ]}
                      />
                      {m.name.trim().length > 0 && !isValidPersonName(m.name) && (
                        <Text style={{ fontSize: 11, color: '#dc2626', fontWeight: '600', marginTop: 3 }}>
                          Only letters, spaces, dots (.), and hyphens (-) are allowed.
                        </Text>
                      )}
                    </View>
                    <View style={[styles.flex1, { minWidth: 0 }]}>
                      <Text style={styles.label}>Role / Designation</Text>
                      <TextInput
                        value={m.designation}
                        onChangeText={(val) =>
                          setPages((p) => {
                            const next = [...p.apexCouncil.members];
                            next[idx] = { ...next[idx], designation: val };
                            return { ...p, apexCouncil: { ...p.apexCouncil, members: next } };
                          })
                        }
                        style={styles.input}
                      />
                    </View>
                  </View>
                  <View style={[styles.flexRow, { flexWrap: 'wrap', alignItems: isMobile ? 'stretch' : 'flex-end' }, isMobile && { flexDirection: 'column', gap: 8 }]}>
                    <View style={[styles.flex1, { minWidth: 0 }]}>
                      {renderPhotoUploadField(
                        'Member Photo',
                        m.photoUrl || '',
                        (val) =>
                          setPages((p) => {
                            const next = [...p.apexCouncil.members];
                            next[idx] = { ...next[idx], photoUrl: val };
                            return { ...p, apexCouncil: { ...p.apexCouncil, members: next } };
                          }),
                        true
                      )}
                    </View>
                    <TouchableOpacity
                      onPress={() =>
                        setPages((p) => ({
                          ...p,
                          apexCouncil: {
                            ...p.apexCouncil,
                            members: p.apexCouncil.members.filter((_, i) => i !== idx)
                          }
                        }))
                      }
                      style={[styles.deleteBtn, { alignSelf: 'flex-end' }]}
                    >
                      <Text style={styles.deleteBtnText}>Remove Member</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </View>
          )}

          {/* Save & Reset Footer */}
          <View style={styles.footerActions}>
            <TouchableOpacity
              onPress={() => setPages(DEFAULT_CFVD_PAGES)}
              style={styles.resetBtn}
            >
              <Text style={styles.resetBtnText}>Reset Default</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={handleSave}
              disabled={saving}
              style={[styles.saveBtn, saving && { opacity: 0.6 }]}
            >
              {!saving && <Ionicons name="checkmark" size={14} color="#ffffff" />}
              <Text style={styles.saveBtnText}>{saving ? 'Saving...' : 'Save CFVD Pages'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
      <PassportPhotoCropperModal
        visible={Boolean(portraitCropCallback)}
        onClose={() => setPortraitCropCallback(null)}
        onConfirm={(res) => {
          if (res.dataUri && portraitCropCallback) {
            portraitCropCallback(res.dataUri);
          }
          setPortraitCropCallback(null);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    marginBottom: 16,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2
  },
  headerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#f8fafc'
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap'
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0f172a'
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: '#dbeafe',
    borderWidth: 1,
    borderColor: '#93c5fd'
  },
  badgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#1d4ed8'
  },
  cardSubtitle: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 3
  },
  chevron: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569'
  },
  body: {
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    gap: 14
  },
  tabsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8
  },
  tabPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc'
  },
  tabPillActive: {
    backgroundColor: '#0f172a',
    borderColor: '#0f172a'
  },
  tabText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155'
  },
  tabTextActive: {
    color: '#f5c43d'
  },
  section: {
    gap: 10
  },
  sectionHeading: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0f172a'
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 4
  },
  flexRow: {
    flexDirection: 'row',
    gap: 10
  },
  flex1: {
    flex: 1
  },
  label: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#334155',
    marginBottom: 4
  },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: '#0f172a',
    backgroundColor: '#ffffff'
  },
  textArea: {
    minHeight: 84
  },
  itemBox: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    padding: 12,
    gap: 8
  },
  addBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#0f172a'
  },
  addBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#ffffff'
  },
  deleteBtn: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca'
  },
  deleteBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#dc2626'
  },
  footerActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    paddingTop: 6
  },
  resetBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc'
  },
  resetBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155'
  },
  saveBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#d97706',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5
  },
  saveBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#ffffff'
  }
});
