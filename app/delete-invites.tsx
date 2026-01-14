import { View, Text, Pressable, FlatList, ActivityIndicator, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useEffect, useState } from 'react';

type Invite = {
  id: string;
  title: string;
  emoji_type: string;
  event_date: string;
  event_time: string | null;
  creator_name: string;
};

export default function DeleteInvitesScreen() {
  const { user } = useAuth();
  const [invites, setInvites] = useState<Invite[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    fetchInvites();
  }, []);

  const fetchInvites = async () => {
    if (!user) return;
    try {
      const today = new Date().toISOString().split('T')[0];
      
      const { data: allEvents } = await supabase
        .from('events')
        .select('id, title, emoji_type, event_date, event_time, created_by')
        .gte('event_date', today)
        .or('cancelled.eq.false,cancelled.is.null');

      if (!allEvents || allEvents.length === 0) {
        setInvites([]);
        setLoading(false);
        return;
      }

      const { data: myResponses } = await supabase
        .from('responses')
        .select('event_id')
        .eq('user_id', user.id);

      const respondedIds = new Set(myResponses?.map(r => r.event_id) || []);
      const pendingEvents = allEvents.filter(e => !respondedIds.has(e.id));

      const invitesWithCreator = await Promise.all(pendingEvents.map(async (event) => {
        const { data: profile } = await supabase
          .from('profiles')
          .select('display_name, username')
          .eq('id', event.created_by)
          .single();

        return {
          id: event.id,
          title: event.title,
          emoji_type: event.emoji_type,
          event_date: event.event_date,
          event_time: event.event_time,
          creator_name: profile?.display_name || profile?.username || 'Anônimo',
        };
      }));

      setInvites(invitesWithCreator);
    } catch (err) {
      console.error('Erro:', err);
    } finally {
      setLoading(false);
    }
  };

  const toggleSelection = (id: string) => {
    const newSelected = new Set(selectedIds);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setSelectedIds(newSelected);
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === invites.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(invites.map(e => e.id)));
    }
  };

  const handleDelete = async () => {
    if (selectedIds.size === 0 || !user) return;
    setDeleting(true);

    try {
      const idsArray = Array.from(selectedIds);
      
      const responses = idsArray.map(eventId => ({
        event_id: eventId,
        user_id: user.id,
        signal: 'ignored',
        read: true,
      }));

      const { error } = await supabase
        .from('responses')
        .upsert(responses, { onConflict: 'event_id,user_id' });

      if (error) throw error;

      router.back();
    } catch (err) {
      console.error('Erro ao eliminar:', err);
    } finally {
      setDeleting(false);
    }
  };

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr + 'T00:00:00');
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    if (date.getTime() === today.getTime()) return 'Hoje';
    
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    if (date.getTime() === tomorrow.getTime()) return 'Amanhã';
    
    return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  };

  const allSelected = invites.length > 0 && selectedIds.size === invites.length;

  const renderInvite = ({ item }: { item: Invite }) => {
    const isSelected = selectedIds.has(item.id);
    
    return (
      <Pressable 
        style={[styles.inviteCard, isSelected && styles.inviteCardSelected]} 
        onPress={() => toggleSelection(item.id)}
      >
        <View style={styles.checkbox}>
          {isSelected ? (
            <Text style={styles.checkboxChecked}>✓</Text>
          ) : (
            <View style={styles.checkboxEmpty} />
          )}
        </View>
        
        <Text style={styles.inviteEmoji}>{item.emoji_type}</Text>
        
        <View style={styles.inviteInfo}>
          <Text style={styles.inviteTitle}>{item.title}</Text>
          <Text style={styles.inviteCreator}>de @{item.creator_name}</Text>
          <View style={styles.inviteDetails}>
            <Text style={styles.inviteDate}>📅 {formatDate(item.event_date)}</Text>
            {item.event_time && <Text style={styles.inviteTime}>🕐 {item.event_time}</Text>}
          </View>
        </View>
      </Pressable>
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#FF9800" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <Text style={styles.backButtonText}>←</Text>
        </Pressable>
        
        <View style={styles.headerCenter}>
          <Text style={styles.headerEmoji}>🗑️</Text>
          <Text style={styles.headerTitle}>Eliminar Convites</Text>
        </View>
        
        <View style={{ width: 40 }} />
      </View>

      {invites.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyEmoji}>✨</Text>
          <Text style={styles.emptyText}>Nenhum convite pendente</Text>
        </View>
      ) : (
        <>
          <Pressable style={styles.selectAllButton} onPress={toggleSelectAll}>
            <View style={styles.checkbox}>
              {allSelected ? (
                <Text style={styles.checkboxChecked}>✓</Text>
              ) : (
                <View style={styles.checkboxEmpty} />
              )}
            </View>
            <Text style={styles.selectAllText}>
              {allSelected ? 'Desmarcar todos' : 'Selecionar todos'} ({invites.length})
            </Text>
          </Pressable>

          <FlatList
            data={invites}
            renderItem={renderInvite}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
          />
          
          <View style={styles.footer}>
            <Pressable 
              style={[styles.deleteButton, selectedIds.size === 0 && styles.deleteButtonDisabled]}
              onPress={handleDelete}
              disabled={selectedIds.size === 0 || deleting}
            >
              <Text style={styles.deleteButtonText}>
                {deleting ? '...' : `ELIMINAR SELECIONADOS (${selectedIds.size})`}
              </Text>
            </Pressable>
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0D0D0D' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0D0D0D' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 20,
    backgroundColor: '#1A1A1A',
  },
  backButton: { padding: 8 },
  backButtonText: { fontSize: 28, color: '#FFF', fontWeight: 'bold' },
  headerCenter: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerEmoji: { fontSize: 24 },
  headerTitle: { fontSize: 20, color: '#FF9800', fontWeight: 'bold' },
  selectAllButton: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    paddingHorizontal: 20,
    backgroundColor: '#1A1A2E',
    borderBottomWidth: 1,
    borderBottomColor: '#333',
  },
  selectAllText: { fontSize: 16, color: '#FFF', marginLeft: 12, fontWeight: '600' },
  listContent: { padding: 16, paddingBottom: 100 },
  inviteCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1A1A2E',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  inviteCardSelected: { borderColor: '#FF9800', backgroundColor: '#2A2A1E' },
  checkbox: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#FF9800',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  checkboxEmpty: { width: 20, height: 20 },
  checkboxChecked: { fontSize: 18, color: '#FF9800', fontWeight: 'bold' },
  inviteEmoji: { fontSize: 36, marginRight: 12 },
  inviteInfo: { flex: 1 },
  inviteTitle: { fontSize: 16, fontWeight: 'bold', color: '#FFF' },
  inviteCreator: { fontSize: 13, color: '#4CAF50', marginTop: 2 },
  inviteDetails: { flexDirection: 'row', gap: 12, marginTop: 4 },
  inviteDate: { fontSize: 13, color: '#AAA' },
  inviteTime: { fontSize: 13, color: '#AAA' },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: 20,
    paddingBottom: 40,
    backgroundColor: '#0D0D0D',
    borderTopWidth: 1,
    borderTopColor: '#333',
  },
  deleteButton: { backgroundColor: '#FF9800', padding: 18, borderRadius: 12, alignItems: 'center' },
  deleteButtonDisabled: { backgroundColor: '#444' },
  deleteButtonText: { color: '#FFF', fontSize: 16, fontWeight: 'bold' },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyEmoji: { fontSize: 48, marginBottom: 12 },
  emptyText: { fontSize: 18, color: '#666' },
});
