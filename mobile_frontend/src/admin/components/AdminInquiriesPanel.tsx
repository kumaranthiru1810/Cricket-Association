import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  TextInput,
  Modal,
  ActivityIndicator,
  useWindowDimensions
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { io, Socket } from 'socket.io-client';
import { adminApi, API_URL, getStoredAdminToken, getStoredSuperAdminToken } from '../services/adminApi';

export interface InquiryItem {
  _id?: string;
  id: string;
  fullName: string;
  topic: string;
  message: string;
  status: 'UNREAD' | 'READ';
  createdAt?: string;
  readAt?: string | null;
  readBy?: string | null;
}

interface AdminInquiriesPanelProps {
  onCountChange?: (total: number, unread: number) => void;
}

function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return '—';
  }
}

export default function AdminInquiriesPanel({ onCountChange }: AdminInquiriesPanelProps) {
  const { width } = useWindowDimensions();
  const isMobile = width < 768;

  const [inquiries, setInquiries] = useState<InquiryItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'UNREAD' | 'READ'>('ALL');

  // View Message Modal
  const [selectedInquiry, setSelectedInquiry] = useState<InquiryItem | null>(null);

  // Delete Confirmation Modal
  const [deleteTarget, setDeleteTarget] = useState<InquiryItem | null>(null);
  const [deleting, setDeleting] = useState<boolean>(false);

  // Dynamic Administrative Office Contact Info (Home Page)
  const [contactExpanded, setContactExpanded] = useState<boolean>(false);
  const [contactAddress, setContactAddress] = useState<string>(
    'District Sports Complex Stadium, Collectorate Road, Virudhunagar – 626002, Tamil Nadu'
  );
  const [contactPhone, setContactPhone] = useState<string>('+91 94430 12345 / 04562 245678');
  const [contactEmail, setContactEmail] = useState<string>('info@cfvd-cricket.org / secretary@cfvd-cricket.org');
  const [contactSaving, setContactSaving] = useState<boolean>(false);
  const [contactFeedback, setContactFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const socketRef = useRef<Socket | null>(null);
  const socketLoadedRef = useRef<boolean>(false);

  const syncCounts = useCallback(
    (list: InquiryItem[]) => {
      if (onCountChange) {
        const unread = list.filter(i => i.status === 'UNREAD').length;
        onCountChange(list.length, unread);
      }
    },
    [onCountChange]
  );

  const loadInquiries = useCallback(async () => {
    setLoading(true);
    setError(null);
    if (socketRef.current?.connected) {
      socketRef.current.emit('inquiries:fetch');
    }
    try {
      const res = await adminApi.getInquiries();
      const list: InquiryItem[] = Array.isArray(res?.inquiries) ? res.inquiries : [];
      setInquiries(list);
      syncCounts(list);
      setError(null);
    } catch (err: any) {
      if (!socketLoadedRef.current) {
        const rawMsg = String(err?.message || '');
        const isTechnical = /\/api\/|Cannot (GET|POST|PUT|PATCH|DELETE)|404 Not Found|HTTP \d{3}|Cannot read properties/i.test(rawMsg);
        setError(isTechnical || !rawMsg ? 'Unable to load inquiries right now. Please try again.' : rawMsg);
      }
    } finally {
      setLoading(false);
    }
  }, [syncCounts]);

  useEffect(() => {
    loadInquiries();
    adminApi
      .getContactInfo()
      .then((res: any) => {
        if (res?.success && res.config) {
          if (res.config.address) setContactAddress(res.config.address);
          if (res.config.phone) setContactPhone(res.config.phone);
          if (res.config.email) setContactEmail(res.config.email);
        }
      })
      .catch(() => {});
  }, [loadInquiries]);

  const handleSaveContactInfo = async () => {
    const trimmedAddress = contactAddress.trim();
    const trimmedPhone = contactPhone.trim();
    const trimmedEmail = contactEmail.trim();
    setContactFeedback(null);

    if (trimmedAddress.length < 5) {
      setContactFeedback({ type: 'error', text: 'Please enter a valid office location / address (min 5 chars).' });
      return;
    }
    if (trimmedPhone.length < 5) {
      setContactFeedback({ type: 'error', text: 'Please enter a valid mobile / phone number.' });
      return;
    }
    if (!trimmedEmail.includes('@') || trimmedEmail.length < 5) {
      setContactFeedback({ type: 'error', text: 'Please enter a valid inquiry email address.' });
      return;
    }

    setContactSaving(true);
    try {
      const res = await adminApi.updateContactInfo({
        address: trimmedAddress,
        phone: trimmedPhone,
        email: trimmedEmail
      });
      if (res?.success) {
        setContactFeedback({ type: 'success', text: 'Home page Administrative Office contact details updated!' });
      } else {
        setContactFeedback({ type: 'error', text: res?.error || 'Failed to update contact details.' });
      }
    } catch (err: any) {
      setContactFeedback({ type: 'error', text: err?.message || 'Failed to update contact details.' });
    } finally {
      setContactSaving(false);
    }
  };

  useEffect(() => {
    const token = getStoredSuperAdminToken() || getStoredAdminToken();
    const socketBase = API_URL.replace(/\/api\/?$/, '');
    const socket = io(socketBase, {
      auth: token ? { token } : undefined,
      transports: ['websocket', 'polling']
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      socket.emit('join:admin');
      socket.emit('join:super-admin');
      socket.emit('inquiries:fetch');
    });

    socket.on('inquiries:list', (payload: any) => {
      const list: InquiryItem[] = Array.isArray(payload?.inquiries) ? payload.inquiries : [];
      socketLoadedRef.current = true;
      setInquiries(list);
      syncCounts(list);
      setError(null);
      setLoading(false);
    });

    socket.on('inquiry:new', (payload: any) => {
      const incoming: InquiryItem | undefined = payload?.inquiry;
      if (!incoming) return;
      const incomingId = incoming.id || incoming._id;
      setInquiries(prev => {
        if (incomingId && prev.some(r => (r.id || r._id) === incomingId)) {
          return prev;
        }
        const next = [incoming, ...prev];
        syncCounts(next);
        return next;
      });
      setError(null);
    });

    socket.on('inquiry:read', (payload: any) => {
      const updated: InquiryItem | undefined = payload?.inquiry;
      if (!updated) return;
      const targetId = updated.id || updated._id;
      setInquiries(prev => {
        const next = prev.map(row =>
          (row.id || row._id) === targetId
            ? { ...row, status: 'READ' as const, readAt: updated.readAt || new Date().toISOString(), readBy: updated.readBy }
            : row
        );
        syncCounts(next);
        return next;
      });
      setSelectedInquiry(prev =>
        prev && (prev.id || prev._id) === targetId
          ? { ...prev, status: 'READ', readAt: updated.readAt || prev.readAt, readBy: updated.readBy || prev.readBy }
          : prev
      );
    });

    socket.on('inquiry:deleted', (payload: any) => {
      const deletedId = payload?.id;
      if (!deletedId) return;
      setInquiries(prev => {
        const next = prev.filter(row => row.id !== deletedId && row._id !== deletedId);
        syncCounts(next);
        return next;
      });
      setSelectedInquiry(prev => (prev && (prev.id === deletedId || prev._id === deletedId) ? null : prev));
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [syncCounts]);

  const handleOpenViewModal = async (item: InquiryItem) => {
    setSelectedInquiry(item);
    if (item.status === 'UNREAD') {
      const targetId = item.id || item._id || '';
      if (!targetId) return;
      try {
        await adminApi.markInquiryRead(targetId);
        setInquiries(prev => {
          const next = prev.map(row =>
            (row.id === item.id || row._id === item._id)
              ? { ...row, status: 'READ' as const, readAt: new Date().toISOString() }
              : row
          );
          if (onCountChange) {
            onCountChange(next.length, next.filter(i => i.status === 'UNREAD').length);
          }
          return next;
        });
        setSelectedInquiry(prev => (prev ? { ...prev, status: 'READ' } : null));
      } catch {
        // Non-blocking: still show the modal even if read-receipt update fails
      }
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const targetId = deleteTarget.id || deleteTarget._id || '';
    if (!targetId) return;

    setDeleting(true);
    try {
      await adminApi.deleteInquiry(targetId);
      setInquiries(prev => {
        const next = prev.filter(row => row.id !== deleteTarget.id && row._id !== deleteTarget._id);
        if (onCountChange) {
          onCountChange(next.length, next.filter(i => i.status === 'UNREAD').length);
        }
        return next;
      });
      if (selectedInquiry && (selectedInquiry.id === deleteTarget.id || selectedInquiry._id === deleteTarget._id)) {
        setSelectedInquiry(null);
      }
      setDeleteTarget(null);
    } catch (err: any) {
      setError(err?.message || 'Failed to delete inquiry.');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const unreadCount = useMemo(() => inquiries.filter(i => i.status === 'UNREAD').length, [inquiries]);
  const readCount = useMemo(() => inquiries.filter(i => i.status === 'READ').length, [inquiries]);

  const filteredInquiries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return inquiries.filter(item => {
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        (item.fullName || '').toLowerCase().includes(q) ||
        (item.topic || '').toLowerCase().includes(q) ||
        (item.message || '').toLowerCase().includes(q)
      );
    });
  }, [inquiries, searchQuery, statusFilter]);

  return (
    <View style={styles.container}>
      {/* Header Banner */}
      <View style={styles.headerCard}>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerEyebrow}>SECRETARIAT COMMUNICATIONS</Text>
          <Text style={styles.headerTitle}>Contact Inquiries</Text>
          <Text style={styles.headerSubtitle}>
            Messages submitted via the "Get in Touch with CFVD" portal form.
          </Text>
        </View>
        <TouchableOpacity style={styles.refreshBtn} onPress={loadInquiries} disabled={loading}>
          <Ionicons name="refresh" size={16} color="#ffffff" />
          <Text style={styles.refreshBtnText}>Refresh</Text>
        </TouchableOpacity>
      </View>

      {/* Dynamic Administrative Office Contact Info Editor */}
      <View
        style={{
          backgroundColor: '#ffffff',
          borderRadius: 12,
          borderWidth: 1,
          borderColor: '#cbd5e1',
          marginBottom: 14,
          overflow: 'hidden'
        }}
      >
        <TouchableOpacity
          activeOpacity={0.75}
          onPress={() => setContactExpanded(prev => !prev)}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: 14,
            paddingVertical: 12,
            backgroundColor: '#f8fafc'
          }}
        >
          <View style={{ flex: 1, marginRight: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Ionicons name="location-outline" size={16} color="#0e184e" />
              <Text style={{ fontSize: 14, fontWeight: '800', color: '#0f172a' }}>
                Administrative Office Contact Info (Home Page)
              </Text>
              <View
                style={{
                  paddingHorizontal: 7,
                  paddingVertical: 2,
                  borderRadius: 999,
                  backgroundColor: '#dcfce7',
                  borderWidth: 1,
                  borderColor: '#22c55e'
                }}
              >
                <Text style={{ fontSize: 10, fontWeight: '800', color: '#166534' }}>LIVE ON HOME</Text>
              </View>
            </View>
            <Text style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
              Change the Location / Address, Mobile Number, and Inquiry Email displayed on the Home page
            </Text>
          </View>
          <Ionicons name={contactExpanded ? 'chevron-up' : 'chevron-down'} size={18} color="#475569" />
        </TouchableOpacity>

        {contactExpanded && (
          <View style={{ padding: 14, borderTopWidth: 1, borderTopColor: '#e2e8f0', gap: 10 }}>
            {contactFeedback && (
              <View
                style={{
                  padding: 10,
                  borderRadius: 8,
                  backgroundColor: contactFeedback.type === 'success' ? '#dcfce7' : '#fee2e2',
                  borderWidth: 1,
                  borderColor: contactFeedback.type === 'success' ? '#86efac' : '#fca5a5'
                }}
              >
                <Text
                  style={{
                    fontSize: 12.5,
                    fontWeight: '700',
                    color: contactFeedback.type === 'success' ? '#166534' : '#991b1b'
                  }}
                >
                  {contactFeedback.text}
                </Text>
              </View>
            )}

            <View>
              <Text style={{ fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: 4 }}>
                Office Location / Address
              </Text>
              <TextInput
                value={contactAddress}
                onChangeText={setContactAddress}
                placeholder="District Sports Complex Stadium, Collectorate Road, Virudhunagar – 626002, Tamil Nadu"
                multiline
                numberOfLines={2}
                style={{
                  borderWidth: 1,
                  borderColor: '#cbd5e1',
                  borderRadius: 8,
                  paddingHorizontal: 10,
                  paddingVertical: 8,
                  fontSize: 13,
                  backgroundColor: '#ffffff',
                  minHeight: 50,
                  textAlignVertical: 'top'
                }}
              />
            </View>

            <View style={{ flexDirection: isMobile ? 'column' : 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: 4 }}>
                  Mobile / Phone Number(s)
                </Text>
                <TextInput
                  value={contactPhone}
                  onChangeText={setContactPhone}
                  placeholder="+91 94430 12345 / 04562 245678"
                  style={{
                    borderWidth: 1,
                    borderColor: '#cbd5e1',
                    borderRadius: 8,
                    paddingHorizontal: 10,
                    paddingVertical: 8,
                    fontSize: 13,
                    backgroundColor: '#ffffff'
                  }}
                />
              </View>

              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: 4 }}>
                  Inquiry Email Address(es)
                </Text>
                <TextInput
                  value={contactEmail}
                  onChangeText={setContactEmail}
                  placeholder="info@cfvd-cricket.org / secretary@cfvd-cricket.org"
                  autoCapitalize="none"
                  keyboardType="email-address"
                  style={{
                    borderWidth: 1,
                    borderColor: '#cbd5e1',
                    borderRadius: 8,
                    paddingHorizontal: 10,
                    paddingVertical: 8,
                    fontSize: 13,
                    backgroundColor: '#ffffff'
                  }}
                />
              </View>
            </View>

            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', paddingTop: 2 }}>
              <TouchableOpacity
                onPress={handleSaveContactInfo}
                disabled={contactSaving}
                style={{
                  paddingHorizontal: 16,
                  paddingVertical: 9,
                  borderRadius: 8,
                  backgroundColor: '#0e184e',
                  opacity: contactSaving ? 0.6 : 1,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6
                }}
              >
                <Ionicons name="checkmark-circle-outline" size={15} color="#ffffff" />
                <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#ffffff' }}>
                  {contactSaving ? 'Saving...' : 'Save Contact Info'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </View>

      {/* Summary Pills */}
      <View style={styles.statsRow}>
        <View style={[styles.statBox, { borderLeftColor: '#0f172a' }]}>
          <Text style={styles.statValue}>{inquiries.length}</Text>
          <Text style={styles.statLabel}>Total Inquiries</Text>
        </View>
        <View style={[styles.statBox, { borderLeftColor: '#d97706' }]}>
          <Text style={[styles.statValue, { color: '#b45309' }]}>{unreadCount}</Text>
          <Text style={styles.statLabel}>Unread</Text>
        </View>
        <View style={[styles.statBox, { borderLeftColor: '#059669' }]}>
          <Text style={[styles.statValue, { color: '#047857' }]}>{readCount}</Text>
          <Text style={styles.statLabel}>Read</Text>
        </View>
      </View>

      {/* Search & Filter Toolbar */}
      <View style={[styles.toolbar, isMobile && { flexDirection: 'column', alignItems: 'stretch' }]}>
        <View style={styles.searchWrap}>
          <Ionicons name="search-outline" size={16} color="#64748b" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search by name, topic, or message..."
            placeholderTextColor="#94a3b8"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={16} color="#94a3b8" />
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.filterGroup}>
          {(['ALL', 'UNREAD', 'READ'] as const).map(f => (
            <TouchableOpacity
              key={f}
              style={[styles.filterBtn, statusFilter === f && styles.filterBtnActive]}
              onPress={() => setStatusFilter(f)}
            >
              <Text style={[styles.filterBtnText, statusFilter === f && styles.filterBtnTextActive]}>
                {f === 'ALL' ? 'All' : f === 'UNREAD' ? 'Unread' : 'Read'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {error && (
        <View style={styles.errorBanner}>
          <Ionicons name="alert-circle" size={16} color="#dc2626" />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}

      {/* List / Table */}
      <View style={styles.listCard}>
        {filteredInquiries.length === 0 ? (
          <View style={styles.centerBox}>
            <Ionicons name="mail-open-outline" size={40} color="#94a3b8" />
            <Text style={styles.emptyTitle}>No Inquiries Found</Text>
            <Text style={styles.centerText}>
              {searchQuery || statusFilter !== 'ALL'
                ? 'Try clearing your search or status filter.'
                : 'No messages have been submitted from the Contact Secretariat form yet.'}
            </Text>
          </View>
        ) : (
          <View>
            {!isMobile && (
              <View style={styles.tableHeader}>
                <Text style={[styles.th, { flex: 1.4 }]}>Full Name</Text>
                <Text style={[styles.th, { flex: 1.6 }]}>Inquiry Topic</Text>
                <Text style={[styles.th, { flex: 2.2 }]}>Message Preview</Text>
                <Text style={[styles.th, { flex: 1.2 }]}>Received</Text>
                <Text style={[styles.th, { width: 90, textAlign: 'center' }]}>Status</Text>
                <Text style={[styles.th, { width: 100, textAlign: 'center' }]}>Actions</Text>
              </View>
            )}

            {filteredInquiries.map((item, idx) => {
              const isUnread = item.status === 'UNREAD';
              return (
                <View
                  key={item.id || item._id || idx}
                  style={[
                    styles.row,
                    isMobile && styles.rowMobile,
                    isUnread && styles.rowUnread
                  ]}
                >
                  <View style={isMobile ? styles.mobileTopRow : { flex: 1.4, paddingRight: 8 }}>
                    <Text style={[styles.cellName, isUnread && { fontWeight: '800' }]} numberOfLines={1}>
                      {item.fullName}
                    </Text>
                    {isMobile && (
                      <View style={[styles.badge, isUnread ? styles.badgeUnread : styles.badgeRead]}>
                        <Text style={[styles.badgeText, isUnread ? styles.badgeTextUnread : styles.badgeTextRead]}>
                          {item.status}
                        </Text>
                      </View>
                    )}
                  </View>

                  <View style={isMobile ? { marginTop: 4 } : { flex: 1.6, paddingRight: 8 }}>
                    <Text style={styles.cellTopic} numberOfLines={1}>
                      {item.topic}
                    </Text>
                  </View>

                  <View style={isMobile ? { marginTop: 4 } : { flex: 2.2, paddingRight: 8 }}>
                    <Text style={styles.cellMsg} numberOfLines={2}>
                      {item.message}
                    </Text>
                  </View>

                  <View style={isMobile ? { marginTop: 6 } : { flex: 1.2, paddingRight: 8 }}>
                    <Text style={styles.cellDate}>{formatDateTime(item.createdAt)}</Text>
                  </View>

                  {!isMobile && (
                    <View style={{ width: 90, alignItems: 'center' }}>
                      <View style={[styles.badge, isUnread ? styles.badgeUnread : styles.badgeRead]}>
                        <Text style={[styles.badgeText, isUnread ? styles.badgeTextUnread : styles.badgeTextRead]}>
                          {item.status}
                        </Text>
                      </View>
                    </View>
                  )}

                  <View style={[styles.actionsCol, isMobile && styles.actionsColMobile]}>
                    <TouchableOpacity
                      style={styles.eyeBtn}
                      onPress={() => handleOpenViewModal(item)}
                      accessibilityLabel="View full message"
                    >
                      <Ionicons name="eye-outline" size={18} color="#1d4ed8" />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.deleteBtn}
                      onPress={() => setDeleteTarget(item)}
                      accessibilityLabel="Delete inquiry"
                    >
                      <Ionicons name="trash-outline" size={18} color="#dc2626" />
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </View>

      {/* Eye Icon Message Detail Modal */}
      <Modal
        visible={!!selectedInquiry}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedInquiry(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                <View style={styles.modalIconBox}>
                  <Ionicons name="mail-open-outline" size={20} color="#0e184e" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.modalTitle}>Inquiry Message</Text>
                  <Text style={styles.modalSubtitle}>{selectedInquiry?.id}</Text>
                </View>
              </View>
              <TouchableOpacity style={styles.modalCloseIcon} onPress={() => setSelectedInquiry(null)}>
                <Ionicons name="close" size={20} color="#475569" />
              </TouchableOpacity>
            </View>

            {selectedInquiry && (
              <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Full Name</Text>
                  <Text style={styles.detailValue}>{selectedInquiry.fullName}</Text>
                </View>

                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Inquiry Topic</Text>
                  <Text style={styles.detailValue}>{selectedInquiry.topic}</Text>
                </View>

                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Submitted On</Text>
                  <Text style={styles.detailValue}>{formatDateTime(selectedInquiry.createdAt)}</Text>
                </View>

                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Message</Text>
                  <View style={styles.messageBox}>
                    <Text style={styles.messageBoxText}>{selectedInquiry.message}</Text>
                  </View>
                </View>
              </ScrollView>
            )}

            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={styles.modalDeleteBtn}
                onPress={() => {
                  if (selectedInquiry) setDeleteTarget(selectedInquiry);
                }}
              >
                <Ionicons name="trash-outline" size={16} color="#dc2626" />
                <Text style={styles.modalDeleteBtnText}>Delete</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalPrimaryBtn} onPress={() => setSelectedInquiry(null)}>
                <Text style={styles.modalPrimaryBtnText}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        visible={!!deleteTarget}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { maxWidth: 420 }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <View style={[styles.modalIconBox, { backgroundColor: '#fee2e2' }]}>
                <Ionicons name="trash-outline" size={20} color="#dc2626" />
              </View>
              <Text style={styles.modalTitle}>Delete Inquiry?</Text>
            </View>
            <Text style={{ fontSize: 13.5, color: '#475569', lineHeight: 20, marginBottom: 18 }}>
              Are you sure you want to permanently delete the inquiry from{' '}
              <Text style={{ fontWeight: '700', color: '#0f172a' }}>{deleteTarget?.fullName}</Text>?
              This action cannot be undone.
            </Text>
            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={styles.cancelBtn}
                disabled={deleting}
                onPress={() => setDeleteTarget(null)}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmDeleteBtn, deleting && { opacity: 0.7 }]}
                disabled={deleting}
                onPress={handleConfirmDelete}
              >
                {deleting ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text style={styles.confirmDeleteBtnText}>Delete</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    gap: 14
  },
  headerCard: {
    backgroundColor: '#0e184e',
    borderRadius: 14,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12
  },
  headerEyebrow: {
    fontSize: 10,
    fontWeight: '800',
    color: '#fbbf24',
    letterSpacing: 1
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#ffffff',
    marginTop: 2
  },
  headerSubtitle: {
    fontSize: 12.5,
    color: '#cbd5e1',
    marginTop: 2
  },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#1e3a8a',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#3b82f6'
  },
  refreshBtnText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontWeight: '700'
  },
  statsRow: {
    flexDirection: 'row',
    gap: 12,
    flexWrap: 'wrap'
  },
  statBox: {
    flex: 1,
    minWidth: 130,
    backgroundColor: '#ffffff',
    borderRadius: 10,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderLeftWidth: 4
  },
  statValue: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0f172a'
  },
  statLabel: {
    fontSize: 12,
    color: '#64748b',
    fontWeight: '600',
    marginTop: 2
  },
  toolbar: {
    backgroundColor: '#ffffff',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12
  },
  searchWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 10,
    height: 38
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: '#0f172a'
  },
  filterGroup: {
    flexDirection: 'row',
    gap: 6
  },
  filterBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 7,
    backgroundColor: '#f1f5f9'
  },
  filterBtnActive: {
    backgroundColor: '#0e184e'
  },
  filterBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569'
  },
  filterBtnTextActive: {
    color: '#ffffff'
  },
  errorBanner: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fca5a5',
    borderRadius: 8,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8
  },
  errorText: {
    color: '#b91c1c',
    fontSize: 12.5,
    fontWeight: '600',
    flex: 1
  },
  listCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    overflow: 'hidden'
  },
  centerBox: {
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0f172a',
    marginTop: 4
  },
  centerText: {
    fontSize: 13,
    color: '#64748b',
    textAlign: 'center'
  },
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    paddingVertical: 12,
    paddingHorizontal: 14
  },
  th: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#475569',
    textTransform: 'uppercase',
    letterSpacing: 0.4
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9'
  },
  rowMobile: {
    flexDirection: 'column',
    alignItems: 'stretch',
    padding: 14
  },
  rowUnread: {
    backgroundColor: '#fffbeb'
  },
  mobileTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8
  },
  cellName: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#0f172a'
  },
  cellTopic: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1e3a8a'
  },
  cellMsg: {
    fontSize: 12.5,
    color: '#475569'
  },
  cellDate: {
    fontSize: 11.5,
    color: '#64748b'
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12
  },
  badgeUnread: {
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#f59e0b'
  },
  badgeRead: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#10b981'
  },
  badgeText: {
    fontSize: 10.5,
    fontWeight: '800'
  },
  badgeTextUnread: {
    color: '#b45309'
  },
  badgeTextRead: {
    color: '#047857'
  },
  actionsCol: {
    width: 100,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8
  },
  actionsColMobile: {
    width: '100%',
    justifyContent: 'flex-end',
    marginTop: 10
  },
  eyeBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    alignItems: 'center',
    justifyContent: 'center'
  },
  deleteBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    alignItems: 'center',
    justifyContent: 'center'
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16
  },
  modalCard: {
    width: '100%',
    maxWidth: 540,
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 20,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 8
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    marginBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0'
  },
  modalIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#eff6ff',
    alignItems: 'center',
    justifyContent: 'center'
  },
  modalTitle: {
    fontSize: 16.5,
    fontWeight: '800',
    color: '#0f172a'
  },
  modalSubtitle: {
    fontSize: 11.5,
    color: '#64748b',
    marginTop: 1
  },
  modalCloseIcon: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: '#f1f5f9'
  },
  detailRow: {
    marginBottom: 12
  },
  detailLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748b',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 4
  },
  detailValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0f172a'
  },
  messageBox: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    padding: 12
  },
  messageBoxText: {
    fontSize: 13.5,
    color: '#1e293b',
    lineHeight: 21
  },
  modalFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 10,
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0'
  },
  modalDeleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 8,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca'
  },
  modalDeleteBtnText: {
    color: '#dc2626',
    fontWeight: '700',
    fontSize: 13
  },
  modalPrimaryBtn: {
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 8,
    backgroundColor: '#0e184e'
  },
  modalPrimaryBtnText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 13
  },
  cancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 8,
    backgroundColor: '#f1f5f9'
  },
  cancelBtnText: {
    color: '#334155',
    fontWeight: '700',
    fontSize: 13
  },
  confirmDeleteBtn: {
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 8,
    backgroundColor: '#dc2626',
    minWidth: 80,
    alignItems: 'center'
  },
  confirmDeleteBtnText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 13
  }
});
