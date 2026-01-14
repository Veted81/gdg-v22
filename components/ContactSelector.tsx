import { useState, useEffect } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, ActivityIndicator } from 'react-native';
import { Check, User, X } from 'lucide-react-native';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';

interface Contact {
  id: string;
  contact_id: string;
  contact_name: string;
  priority: string;
  profile?: {
    username: string;
    display_name: string;
  };
}

interface ContactSelectorProps {
  visible: boolean;
  onClose: () => void;
  onSend: (selectedContacts: Contact[]) => void;
  eventTitle: string;
}

export function ContactSelector({ visible, onClose, onSend, eventTitle }: ContactSelectorProps) {
  const { user } = useAuth();
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (visible && user) {
      fetchContacts();
    }
  }, [visible, user]);

  const fetchContacts = async () => {
    if (!user) return;
    setLoading(true);
    
    const { data, error } = await supabase
      .from('contacts')
      .select(`
        id,
        contact_id,
        contact_name,
        priority,
        profile:profiles!contacts_contact_id_fkey(username, display_name)
      `)
      .eq('user_id', user.id)
      .order('priority', { ascending: false });

    if (!error && data) {
      setContacts(data as Contact[]);
      // Auto-select priority contacts
      const priorityIds = new Set(
        data.filter(c => c.priority === 'high').map(c => c.id)
      );
      setSelectedIds(priorityIds);
    }
    setLoading(false);
  };

  const toggleContact = (id: string) => {
    const newSelected = new Set(selectedIds);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setSelectedIds(newSelected);
  };

  const selectAll = () => {
    setSelectedIds(new Set(contacts.map(c => c.id)));
  };

  const selectNone = () => {
    setSelectedIds(new Set());
  };

  const handleSend = () => {
    const selected = contacts.filter(c => selectedIds.has(c.id));
    onSend(selected);
  };

  if (!visible) return null;

  return (
    <View style={styles.overlay}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Pressable onPress={onClose} style={styles.closeButton}>
            <X size={24} color="#FFFFFF" />
          </Pressable>
          <View style={styles.headerCenter}>
            <Text style={styles.title}>Send Signal</Text>
            <Text style={styles.subtitle}>{eventTitle}</Text>
          </View>
          <View style={styles.headerRight} />
        </View>

        <View style={styles.selectActions}>
          <Pressable onPress={selectAll} style={styles.selectButton}>
            <Text style={styles.selectButtonText}>Select All</Text>
          </Pressable>
          <Pressable onPress={selectNone} style={styles.selectButton}>
            <Text style={styles.selectButtonText}>Clear</Text>
          </Pressable>
        </View>

        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#4CAF50" />
          </View>
        ) : contacts.length === 0 ? (
          <View style={styles.emptyContainer}>
            <User size={48} color="#4C4C4C" />
            <Text style={styles.emptyText}>No contacts yet</Text>
            <Text style={styles.emptyHint}>Add contacts in your Profile</Text>
          </View>
        ) : (
          <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
            {contacts.map((contact) => {
              const isSelected = selectedIds.has(contact.id);
              const isPriority = contact.priority === 'high';
              
              return (
                <Pressable
                  key={contact.id}
                  style={[styles.contactItem, isSelected && styles.contactItemSelected]}
                  onPress={() => toggleContact(contact.id)}
                >
                  <View style={[styles.avatar, isPriority && styles.avatarPriority]}>
                    <Text style={styles.avatarText}>
                      {contact.contact_name.charAt(0).toUpperCase()}
                    </Text>
                  </View>
                  
                  <View style={styles.contactInfo}>
                    <Text style={styles.contactName}>{contact.contact_name}</Text>
                    {isPriority && (
                      <Text style={styles.priorityBadge}>⭐ Priority</Text>
                    )}
                  </View>

                  <View style={[styles.checkbox, isSelected && styles.checkboxSelected]}>
                    {isSelected && <Check size={16} color="#FFFFFF" />}
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>
        )}

        <View style={styles.footer}>
          <Pressable
            style={[styles.sendButton, selectedIds.size === 0 && styles.sendButtonDisabled]}
            onPress={handleSend}
            disabled={selectedIds.size === 0}
          >
            <Text style={styles.sendButtonText}>
              SEND TO {selectedIds.size} CONTACT{selectedIds.size !== 1 ? 'S' : ''}
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.9)',
    zIndex: 100,
  },
  container: {
    flex: 1,
    backgroundColor: '#0D0D0D',
    paddingTop: 60,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#2A2A2A',
  },
  closeButton: {
    padding: 8,
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
  },
  headerRight: {
    width: 40,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  subtitle: {
    fontSize: 14,
    color: '#6C6C6C',
    marginTop: 2,
  },
  selectActions: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#1A1A1A',
  },
  selectButton: {
    paddingVertical: 6,
    paddingHorizontal: 16,
  },
  selectButtonText: {
    fontSize: 14,
    color: '#4CAF50',
    fontWeight: '600',
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  emptyHint: {
    fontSize: 14,
    color: '#6C6C6C',
  },
  list: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  contactItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    marginBottom: 8,
    backgroundColor: '#1A1A1A',
  },
  contactItemSelected: {
    backgroundColor: 'rgba(76, 175, 80, 0.15)',
    borderWidth: 1,
    borderColor: '#4CAF50',
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#2A2A2A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarPriority: {
    backgroundColor: 'rgba(76, 175, 80, 0.3)',
    borderWidth: 2,
    borderColor: '#4CAF50',
  },
  avatarText: {
    fontSize: 20,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  contactInfo: {
    flex: 1,
    marginLeft: 12,
  },
  contactName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  priorityBadge: {
    fontSize: 12,
    color: '#4CAF50',
    marginTop: 2,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#4C4C4C',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxSelected: {
    backgroundColor: '#4CAF50',
    borderColor: '#4CAF50',
  },
  footer: {
    padding: 16,
    paddingBottom: 32,
    borderTopWidth: 1,
    borderTopColor: '#2A2A2A',
  },
  sendButton: {
    backgroundColor: '#4CAF50',
    paddingVertical: 18,
    borderRadius: 16,
    alignItems: 'center',
  },
  sendButtonDisabled: {
    backgroundColor: '#2A2A2A',
  },
  sendButtonText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 1,
  },
});
