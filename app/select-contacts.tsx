import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  SafeAreaView,
  TextInput,
  Alert,
  ActivityIndicator,
  Modal,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Contacts from 'expo-contacts';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';

interface Contact {
  id: string;
  name: string;
  phone?: string;
  username?: string;
  isGdgUser: boolean;
  gdgUserId?: string;
  selected: boolean;
}

export default function SelectContactsScreen() {
  const { user } = useAuth();
  const params = useLocalSearchParams<{
    emoji: string;
    date: string;
    time?: string;
    location?: string;
    medicalContext?: string;
  }>();

  const [contacts, setContacts] = useState<Contact[]>([]);
  const [gdgUsers, setGdgUsers] = useState<Contact[]>([]);
  const [filteredContacts, setFilteredContacts] = useState<Contact[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);

  // Carregar contatos e usuários GDG
  useEffect(() => {
    loadData();
  }, []);

  // Filtrar contatos
  useEffect(() => {
    const query = searchQuery.toLowerCase().replace('@', '');
    
    if (query === '') {
      // Mostrar usuários GDG primeiro, depois contatos do celular
      const combined = [...gdgUsers, ...contacts];
      setFilteredContacts(combined);
    } else {
      // Buscar em ambas as listas
      const filteredGdg = gdgUsers.filter(
        (c) => c.username?.toLowerCase().includes(query) || 
               c.name.toLowerCase().includes(query) ||
               c.phone?.includes(query)
      );
      const filteredPhone = contacts.filter(
        (c) => c.name.toLowerCase().includes(query) || 
               c.phone?.includes(query)
      );
      setFilteredContacts([...filteredGdg, ...filteredPhone]);
    }
  }, [searchQuery, contacts, gdgUsers]);

  const loadData = async () => {
    try {
      // 1. Carregar usuários GDG (exceto o próprio usuário)
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, username, display_name, phone_number')
        .neq('id', user?.id || '');

      const gdgContacts: Contact[] = (profiles || []).map((p) => ({
        id: `gdg-${p.id}`,
        name: p.display_name || p.username || 'Usuário GDG',
        phone: p.phone_number,
        username: p.username,
        isGdgUser: true,
        gdgUserId: p.id,
        selected: false,
      }));

      setGdgUsers(gdgContacts);

      // 2. Carregar contatos do celular
      const { status } = await Contacts.requestPermissionsAsync();
      
      if (status === 'granted') {
        const { data } = await Contacts.getContactsAsync({
          fields: [Contacts.Fields.Name, Contacts.Fields.PhoneNumbers],
          sort: Contacts.SortTypes.FirstName,
        });

        // Normalizar números de telefone dos perfis GDG
        const gdgPhones = new Set(
          (profiles || [])
            .filter(p => p.phone_number)
            .map(p => normalizePhone(p.phone_number))
        );

        const formattedContacts: Contact[] = data
          .filter((c) => c.name && c.phoneNumbers?.length)
          .map((c) => {
            const phone = c.phoneNumbers?.[0]?.number || '';
            
            return {
              id: c.id || Math.random().toString(),
              name: c.name || 'Sem nome',
              phone: phone,
              isGdgUser: false,
              selected: false,
            };
          })
          // Filtrar contatos que já estão na lista GDG
          .filter(c => !gdgPhones.has(normalizePhone(c.phone || '')));

        setContacts(formattedContacts);
      }
    } catch (error) {
      console.error('Erro ao carregar dados:', error);
    } finally {
      setLoading(false);
    }
  };

  // Normalizar número de telefone para comparação
  const normalizePhone = (phone: string): string => {
    return phone.replace(/\D/g, '').slice(-10);
  };

  const toggleContact = (id: string) => {
    // Atualizar em ambas as listas
    setGdgUsers((prev) =>
      prev.map((c) =>
        c.id === id ? { ...c, selected: !c.selected } : c
      )
    );
    setContacts((prev) =>
      prev.map((c) =>
        c.id === id ? { ...c, selected: !c.selected } : c
      )
    );
  };

  const selectedContacts = [...gdgUsers, ...contacts].filter((c) => c.selected);
  const selectedCount = selectedContacts.length;

  // Gerar código único para o evento
  const generateLinkCode = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
  };

  // Mapear emoji para título
  const emojiToTitle: Record<string, string> = {
    '🍺': 'Cerveja',
    '🍽️': 'Jantar',
    '☕': 'Café',
    '🎬': 'Cinema',
    '🎮': 'Games',
    '🎤': 'Karaokê',
    '🎂': 'Aniversário',
    '🎉': 'Festa',
    '🏖️': 'Praia',
    '✈️': 'Viagem',
    '🚗': 'Road Trip',
    '⛵': 'Barco',
    '⚽': 'Futebol',
    '⛳': 'Golfe',
    '🏋️': 'Academia',
    '🤝': 'Reunião',
    '👥': 'Encontro',
    '💼': 'Trabalho',
    '🏥': 'Hospital',
    '⛪': 'Igreja',
  };

  const handleSend = async () => {
    if (selectedCount === 0) {
      Alert.alert('Selecione contatos', 'Escolha pelo menos 1 contato.');
      return;
    }

    if (!user) {
      Alert.alert('Erro', 'Você precisa estar logado.');
      return;
    }

    // Verificar se há pelo menos um usuário GDG selecionado
    const gdgSelected = selectedContacts.filter(c => c.isGdgUser && c.gdgUserId);
    
    if (gdgSelected.length === 0) {
      Alert.alert(
        'Atenção', 
        'Selecione pelo menos um usuário GDG (marcado com @). Contatos que não usam GDG não receberão o convite no app.'
      );
      return;
    }

    setSending(true);

    try {
      // 1. Criar o evento no Supabase
      const linkCode = generateLinkCode();
      const eventDate = params.date ? new Date(params.date).toISOString().split('T')[0] : new Date().toISOString().split('T')[0];
      const eventTime = params.time ? new Date(params.time).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : null;
      const title = emojiToTitle[params.emoji || '🎉'] || 'Evento';

      const { data: eventData, error: eventError } = await supabase
        .from('events')
        .insert({
          title: title,
          emoji_type: params.emoji || '🎉',
          event_date: eventDate,
          event_time: eventTime,
          link_code: linkCode,
          created_by: user.id,
          location: params.location || null,
          medical_context: params.medicalContext || null,
        })
        .select('id')
        .single();

      if (eventError || !eventData) {
        console.error('Erro ao criar evento:', eventError);
        Alert.alert('Erro', 'Não foi possível criar o evento.');
        setSending(false);
        return;
      }

      // 2. Criar convites para usuários GDG selecionados
      const invites = gdgSelected.map(contact => ({
        event_id: eventData.id,
        user_id: contact.gdgUserId,
        signal: 'pending',
        created_at: new Date().toISOString(),
      }));

      if (invites.length > 0) {
        const { error: inviteError } = await supabase
          .from('responses')
          .insert(invites);

        if (inviteError) {
          console.error('Erro ao criar convites:', inviteError);
          // Não bloquear - evento foi criado
        }
      }

      // 3. Sucesso
      setShowSuccess(true);
      setTimeout(() => {
        setShowSuccess(false);
        router.replace('/');
      }, 1500);

    } catch (error: any) {
      console.error('Erro:', error);
      Alert.alert('Erro', 'Falha ao criar evento.');
      setSending(false);
    }
  };

  // Formatar data/hora para exibição
  const formatDateTime = () => {
    const parts = [];
    if (params.date) {
      const date = new Date(params.date);
      parts.push(date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }));
    }
    if (params.time) {
      const time = new Date(params.time);
      parts.push(time.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
    }
    return parts.join(' às ');
  };

  const renderContact = ({ item }: { item: Contact }) => (
    <TouchableOpacity
      style={[styles.contactItem, item.selected && styles.contactItemSelected]}
      onPress={() => toggleContact(item.id)}
      activeOpacity={0.7}
    >
      <View style={[
        styles.avatar, 
        item.selected && styles.avatarSelected,
        item.isGdgUser && styles.avatarGdg
      ]}>
        {item.selected ? (
          <Ionicons name="checkmark" size={20} color="#fff" />
        ) : (
          <Text style={styles.avatarText}>
            {item.isGdgUser ? '@' : item.name.charAt(0).toUpperCase()}
          </Text>
        )}
      </View>
      <View style={styles.contactInfo}>
        <View style={styles.nameRow}>
          <Text style={styles.contactName}>{item.name}</Text>
          {item.isGdgUser && (
            <View style={styles.gdgBadge}>
              <Text style={styles.gdgBadgeText}>GDG</Text>
            </View>
          )}
        </View>
        {item.username && (
          <Text style={styles.contactUsername}>@{item.username}</Text>
        )}
        {item.phone && !item.username && (
          <Text style={styles.contactPhone}>{item.phone}</Text>
        )}
      </View>
    </TouchableOpacity>
  );

  const clearSelection = () => {
    setGdgUsers((prev) => prev.map((c) => ({ ...c, selected: false })));
    setContacts((prev) => prev.map((c) => ({ ...c, selected: false })));
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Modal de Sucesso */}
      <Modal visible={showSuccess} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.successModal}>
            <Text style={styles.successEmoji}>✅</Text>
            <Text style={styles.successTitle}>Evento Criado!</Text>
            <Text style={styles.successSubtitle}>
              {selectedCount} convite{selectedCount > 1 ? 's' : ''} enviado{selectedCount > 1 ? 's' : ''}
            </Text>
          </View>
        </View>
      </Modal>

      {/* Header com resumo do evento */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <View style={styles.eventSummary}>
          <Text style={styles.eventEmoji}>{params.emoji}</Text>
          <Text style={styles.eventDate}>{formatDateTime()}</Text>
        </View>
      </View>

      {/* Título */}
      <Text style={styles.title}>Quem você quer convidar?</Text>

      {/* Barra de busca */}
      <View style={styles.searchContainer}>
        <Ionicons name="search" size={20} color="#888" />
        <TextInput
          style={styles.searchInput}
          placeholder="Buscar @username ou nome..."
          placeholderTextColor="#888"
          value={searchQuery}
          onChangeText={setSearchQuery}
          autoCapitalize="none"
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => setSearchQuery('')}>
            <Ionicons name="close-circle" size={20} color="#888" />
          </TouchableOpacity>
        )}
      </View>

      {/* Info sobre usuários GDG */}
      <View style={styles.infoBar}>
        <Ionicons name="information-circle" size={16} color="#4CAF50" />
        <Text style={styles.infoText}>
          Usuários com badge GDG receberão o convite no app
        </Text>
      </View>

      {/* Selecionados */}
      {selectedCount > 0 && (
        <View style={styles.selectedBar}>
          <Text style={styles.selectedText}>
            {selectedCount} selecionado{selectedCount > 1 ? 's' : ''}
          </Text>
          <TouchableOpacity onPress={clearSelection}>
            <Text style={styles.clearText}>Limpar</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Lista de contatos */}
      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#4CAF50" />
          <Text style={styles.loadingText}>Carregando...</Text>
        </View>
      ) : (
        <FlatList
          data={filteredContacts}
          renderItem={renderContact}
          keyExtractor={(item) => item.id}
          style={styles.list}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons name="people-outline" size={48} color="#888" />
              <Text style={styles.emptyText}>
                {searchQuery ? 'Nenhum contato encontrado' : 'Nenhum contato disponível'}
              </Text>
            </View>
          }
        />
      )}

      {/* Botão Enviar */}
      {selectedCount > 0 && (
        <View style={styles.bottomContainer}>
          <TouchableOpacity 
            style={[styles.sendButton, sending && styles.sendButtonDisabled]} 
            onPress={handleSend}
            disabled={sending}
          >
            {sending ? (
              <ActivityIndicator size="small" color="#000" />
            ) : (
              <Ionicons name="send" size={20} color="#000" />
            )}
            <Text style={styles.sendButtonText}>
              {sending ? 'ENVIANDO...' : `ENVIAR PARA ${selectedCount} CONTATO${selectedCount > 1 ? 'S' : ''}`}
            </Text>
          </TouchableOpacity>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0a0a0f',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#1a1a2e',
  },
  backButton: {
    padding: 8,
  },
  eventSummary: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 8,
    gap: 12,
  },
  eventEmoji: {
    fontSize: 28,
  },
  eventDate: {
    color: '#4CAF50',
    fontSize: 16,
    fontWeight: '600',
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#fff',
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 12,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1a1a2e',
    marginHorizontal: 16,
    marginBottom: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    color: '#fff',
    fontSize: 16,
    paddingVertical: 12,
  },
  infoBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 6,
  },
  infoText: {
    color: '#888',
    fontSize: 12,
  },
  selectedBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: '#1a2e1a',
  },
  selectedText: {
    color: '#4CAF50',
    fontSize: 14,
    fontWeight: '600',
  },
  clearText: {
    color: '#888',
    fontSize: 14,
  },
  list: {
    flex: 1,
  },
  listContent: {
    paddingBottom: 100,
  },
  contactItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#1a1a2e',
  },
  contactItemSelected: {
    backgroundColor: '#1a2e1a',
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#2d2d44',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarSelected: {
    backgroundColor: '#4CAF50',
  },
  avatarGdg: {
    backgroundColor: '#1a4a1a',
    borderWidth: 2,
    borderColor: '#4CAF50',
  },
  avatarText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
  },
  contactInfo: {
    flex: 1,
    marginLeft: 12,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  contactName: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '500',
  },
  gdgBadge: {
    backgroundColor: '#4CAF50',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  gdgBadgeText: {
    color: '#000',
    fontSize: 10,
    fontWeight: 'bold',
  },
  contactUsername: {
    color: '#4CAF50',
    fontSize: 14,
    marginTop: 2,
  },
  contactPhone: {
    color: '#888',
    fontSize: 14,
    marginTop: 2,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    color: '#888',
    fontSize: 16,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 60,
    gap: 12,
  },
  emptyText: {
    color: '#888',
    fontSize: 16,
  },
  bottomContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: 16,
    paddingBottom: 32,
    backgroundColor: '#0a0a0f',
  },
  sendButton: {
    backgroundColor: '#4CAF50',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    borderRadius: 12,
    gap: 8,
  },
  sendButtonDisabled: {
    backgroundColor: '#3a8a3a',
  },
  sendButtonText: {
    color: '#000',
    fontSize: 16,
    fontWeight: 'bold',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  successModal: {
    backgroundColor: '#1a1a2e',
    borderRadius: 20,
    padding: 40,
    alignItems: 'center',
    gap: 12,
  },
  successEmoji: {
    fontSize: 60,
  },
  successTitle: {
    color: '#4CAF50',
    fontSize: 24,
    fontWeight: 'bold',
  },
  successSubtitle: {
    color: '#888',
    fontSize: 16,
  },
});
