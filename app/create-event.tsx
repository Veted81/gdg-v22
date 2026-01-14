import { View, Text, TextInput, Pressable, ScrollView, Alert, StyleSheet, Modal } from 'react-native';
import { router } from 'expo-router';
import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';

const EMOJI_OPTIONS: { emoji: string; label: string; isMedical?: boolean }[] = [
  { emoji: '🏋️', label: 'Academia' },
  { emoji: '⚽', label: 'Futebol' },
  { emoji: '🍕', label: 'Jantar' },
  { emoji: '🎬', label: 'Cinema' },
  { emoji: '☕', label: 'Café' },
  { emoji: '🎮', label: 'Games' },
  { emoji: '🏖️', label: 'Praia' },
  { emoji: '🎉', label: 'Festa' },
  { emoji: '💼', label: 'Trabalho' },
  { emoji: '🤝', label: 'Reunião' },
  { emoji: '🏌️', label: 'Golfe' },
  { emoji: '📚', label: 'Estudo' },
  { emoji: '🏥', label: 'Médico', isMedical: true },
];

const MEDICAL_CONTEXTS = [
  { key: 'visit', color: '#4CAF50', emoji: '🟢' },
  { key: 'appointment', color: '#FFC107', emoji: '🟡' },
  { key: 'emergency', color: '#F44336', emoji: '🔴' },
];

function generateLinkCode(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

export default function CreateEventScreen() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const [title, setTitle] = useState('');
  const [selectedEmoji, setSelectedEmoji] = useState('🎉');
  const [loading, setLoading] = useState(false);
  const [showMedicalModal, setShowMedicalModal] = useState(false);
  const [medicalContext, setMedicalContext] = useState<string | null>(null);

  const handleEmojiPress = (emoji: string, isMedical?: boolean) => {
    if (isMedical) {
      setShowMedicalModal(true);
    } else {
      setSelectedEmoji(emoji);
      setMedicalContext(null); // Limpar contexto médico se outro emoji
    }
  };

  const handleMedicalSelect = (context: string) => {
    setSelectedEmoji('🏥');
    setMedicalContext(context);
    setShowMedicalModal(false);
  };

  const handleCreate = async () => {
    if (!title.trim()) {
      Alert.alert('Erro', 'Digite um título para o evento');
      return;
    }

    if (!user?.id) {
      Alert.alert('Erro', 'Usuário não autenticado');
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.from('events').insert({
        title: title.trim(),
        emoji_type: selectedEmoji,
        event_date: new Date().toISOString(),
        created_by: user.id,
        link_code: generateLinkCode(),
        medical_context: medicalContext,
      });

      if (error) {
        console.error('Erro Supabase:', error);
        throw error;
      }

      Alert.alert('Sucesso', 'Evento criado!', [
        { text: 'OK', onPress: () => router.back() }
      ]);
    } catch (err: any) {
      console.error('Erro ao criar evento:', err);
      Alert.alert('Erro', err.message || 'Não foi possível criar o evento');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      {/* Modal de Contexto Médico */}
      <Modal visible={showMedicalModal} transparent animationType="fade">
        <Pressable style={styles.modalOverlay} onPress={() => setShowMedicalModal(false)}>
          <Pressable style={styles.medicalModalContent} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.medicalModalTitle}>{t('medicalContext') || 'Contexto Médico'}</Text>
            <Text style={styles.medicalModalSubtitle}>Selecione o nível de urgência</Text>
            
            {MEDICAL_CONTEXTS.map((ctx) => (
              <Pressable
                key={ctx.key}
                style={[styles.medicalOption, { borderLeftColor: ctx.color }]}
                onPress={() => handleMedicalSelect(ctx.key)}
              >
                <View style={styles.medicalOptionLeft}>
                  <View style={[styles.medicalCross, { backgroundColor: ctx.color }]}>
                    <Text style={styles.medicalCrossText}>✚</Text>
                  </View>
                  <View>
                    <Text style={styles.medicalOptionTitle}>{t(`medical${ctx.key.charAt(0).toUpperCase() + ctx.key.slice(1)}` as any) || ctx.key}</Text>
                    <Text style={styles.medicalOptionDesc}>{t(`medical${ctx.key.charAt(0).toUpperCase() + ctx.key.slice(1)}Desc` as any) || ''}</Text>
                  </View>
                </View>
                <Text style={styles.medicalOptionEmoji}>{ctx.emoji}</Text>
              </Pressable>
            ))}
            
            <Pressable style={styles.medicalCancelButton} onPress={() => setShowMedicalModal(false)}>
              <Text style={styles.medicalCancelText}>{t('cancel') || 'Cancelar'}</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      <View style={styles.header}>
        <Pressable onPress={() => router.back()}>
          <Text style={styles.backButton}>←</Text>
        </Pressable>
        <Text style={styles.headerTitle}>Criar Evento</Text>
        <View style={styles.placeholder} />
      </View>

      <ScrollView style={styles.content}>
        <Text style={styles.label}>Título do Evento</Text>
        <TextInput
          style={styles.input}
          value={title}
          onChangeText={setTitle}
          placeholder="Ex: Futebol domingo"
          placeholderTextColor="#666"
        />

        <Text style={styles.label}>Escolha um emoji</Text>
        <View style={styles.emojiGrid}>
          {EMOJI_OPTIONS.map((option) => (
            <Pressable
              key={option.emoji}
              onPress={() => handleEmojiPress(option.emoji, option.isMedical)}
              style={[
                styles.emojiButton,
                selectedEmoji === option.emoji && styles.emojiButtonSelected,
              ]}
            >
              <Text style={styles.emoji}>{option.emoji}</Text>
              <Text style={styles.emojiLabel}>{option.label}</Text>
              {option.isMedical && medicalContext && selectedEmoji === '🏥' && (
                <View style={[styles.medicalBadge, { 
                  backgroundColor: medicalContext === 'visit' ? '#4CAF50' : 
                                   medicalContext === 'appointment' ? '#FFC107' : '#F44336' 
                }]}>
                  <Text style={styles.medicalBadgeText}>✚</Text>
                </View>
              )}
            </Pressable>
          ))}
        </View>

        <Pressable
          style={[styles.createButton, loading && styles.createButtonDisabled]}
          onPress={handleCreate}
          disabled={loading}
        >
          <Text style={styles.createButtonText}>
            {loading ? 'Criando...' : 'CRIAR EVENTO'}
          </Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0D0D0D' },
  header: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'center', 
    paddingHorizontal: 20, 
    paddingTop: 60, 
    paddingBottom: 20, 
    backgroundColor: '#1A1A1A' 
  },
  backButton: { fontSize: 32, color: '#FFF', fontWeight: 'bold' },
  headerTitle: { fontSize: 20, color: '#FFF', fontWeight: 'bold' },
  placeholder: { width: 40 },
  content: { flex: 1, padding: 20 },
  label: { fontSize: 16, color: '#FFF', fontWeight: 'bold', marginBottom: 12, marginTop: 20 },
  input: { 
    backgroundColor: '#1A1A1A', 
    borderRadius: 12, 
    padding: 16, 
    color: '#FFF', 
    fontSize: 16, 
    borderWidth: 1, 
    borderColor: '#333' 
  },
  emojiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  emojiButton: { 
    width: 80, 
    height: 80, 
    backgroundColor: '#1A1A1A', 
    borderRadius: 12, 
    alignItems: 'center', 
    justifyContent: 'center', 
    borderWidth: 2, 
    borderColor: '#333',
    position: 'relative',
  },
  emojiButtonSelected: { borderColor: '#4CAF50', backgroundColor: '#1E3A1E' },
  emoji: { fontSize: 32, marginBottom: 4 },
  emojiLabel: { fontSize: 10, color: '#888' },
  createButton: { 
    backgroundColor: '#4CAF50', 
    marginTop: 40, 
    paddingVertical: 18, 
    borderRadius: 12, 
    alignItems: 'center' 
  },
  createButtonDisabled: { backgroundColor: '#2E7D32' },
  createButtonText: { color: '#FFF', fontSize: 18, fontWeight: 'bold', letterSpacing: 2 },
  
  // Modal médico
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.85)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  medicalModalContent: {
    backgroundColor: '#1A1A1A',
    borderRadius: 20,
    padding: 24,
    width: '85%',
  },
  medicalModalTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#FFF',
    textAlign: 'center',
    marginBottom: 8,
  },
  medicalModalSubtitle: {
    fontSize: 14,
    color: '#888',
    textAlign: 'center',
    marginBottom: 24,
  },
  medicalOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#2A2A2A',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderLeftWidth: 4,
  },
  medicalOptionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  medicalCross: {
    width: 36,
    height: 36,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  medicalCrossText: {
    color: '#FFF',
    fontSize: 20,
    fontWeight: 'bold',
  },
  medicalOptionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFF',
  },
  medicalOptionDesc: {
    fontSize: 12,
    color: '#888',
    marginTop: 2,
  },
  medicalOptionEmoji: {
    fontSize: 24,
  },
  medicalCancelButton: {
    padding: 16,
    alignItems: 'center',
    marginTop: 8,
  },
  medicalCancelText: {
    color: '#888',
    fontSize: 16,
  },
  medicalBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  medicalBadgeText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: 'bold',
  },
});
