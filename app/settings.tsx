import { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  TextInput,
  ActivityIndicator,
  Modal,
  Switch,
} from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowLeft, Search, Trash2, User, AtSign, UserPlus, Users, Check, Globe, Volume2 } from 'lucide-react-native';
import { supabase, Contact, SearchedUser } from '@/lib/supabase';
import { useTheme, ThemeColor } from "@/contexts/ThemeContext";
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { useSound } from '@/contexts/SoundContext';
import { languageNames, Language } from '@/lib/translations';

// Contatos simplificados - sem sistema de prioridade

function ContactCard({
  contact,
  onDelete,
}: {
  contact: Contact;
  onDelete: () => void;
}) {
  return (
    <View style={styles.contactCard}>
      <View style={styles.contactInfo}>
        <View style={styles.contactIcon}>
          <User size={20} color="#888" />
        </View>
        <View style={styles.contactText}>
          <View style={styles.contactNameRow}>
            <Text style={styles.contactName}>
              {contact.contact?.display_name || 'Unknown'}
            </Text>
            {contact.is_mutual && (
              <View style={styles.mutualBadge}>
                <Users size={10} color="#4CAF50" />
              </View>
            )}
          </View>
          <Text style={styles.contactUsername}>
            @{contact.contact?.username || 'unknown'}
          </Text>
        </View>
      </View>

      <Pressable onPress={onDelete} style={styles.deleteButton}>
        <Trash2 size={18} color="#F44336" />
      </Pressable>
    </View>
  );
}

function SearchResultCard({
  user,
  onAdd,
  isAdded,
}: {
  user: SearchedUser;
  onAdd: () => void;
  isAdded: boolean;
}) {
  if (isAdded) {
    return (
      <View style={styles.searchResultCard}>
        <View style={styles.contactInfo}>
          <View style={styles.contactIcon}>
            <User size={20} color="#888" />
          </View>
          <View style={styles.contactText}>
            <Text style={styles.contactName}>{user.display_name || 'Unknown'}</Text>
            <Text style={styles.contactUsername}>@{user.username}</Text>
          </View>
        </View>
        <View style={styles.addedBadge}>
          <Check size={16} color="#4CAF50" />
          <Text style={styles.addedText}>Added</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.searchResultCard}>
      <View style={styles.contactInfo}>
        <View style={styles.contactIcon}>
          <User size={20} color="#888" />
        </View>
        <View style={styles.contactText}>
          <Text style={styles.contactName}>{user.display_name || 'Unknown'}</Text>
          <Text style={styles.contactUsername}>@{user.username}</Text>
        </View>
      </View>
      <Pressable
        onPress={onAdd}
        style={styles.addContactButton}
      >
        <UserPlus size={18} color="#4CAF50" />
        <Text style={styles.addContactText}>Add</Text>
      </Pressable>
    </View>
  );
}

export default function SettingsScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { language, setLanguage, t, showSloganPrompt, setShowSloganPrompt, pendingLanguage, confirmLanguageChange } = useLanguage();
  const { theme, setTheme, themeOptions, colors } = useTheme();
  const { soundEnabled, setSoundEnabled, playSound } = useSound();
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchedUser[]>([]);
  const [searching, setSearching] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showLanguageModal, setShowLanguageModal] = useState(false);
  const [showThemeModal, setShowThemeModal] = useState(false);
  const [previewTheme, setPreviewTheme] = useState<ThemeColor>(theme); // Para preview em tempo real

  // Atualizar previewTheme quando abrir o modal
  const openThemeModal = () => {
    setPreviewTheme(theme);
    setShowThemeModal(true);
  };

  // Cores do preview
  const getPreviewColors = () => {
    const themeColors: Record<ThemeColor, { bg: string; card: string; text: string }> = {
      negro: { bg: '#0D0D0D', card: '#1A1A1A', text: '#FFFFFF' },
      offwhite: { bg: '#F5F5F0', card: '#FFFFFF', text: '#1A1A1A' },
      navy: { bg: '#1A1A2E', card: '#2A2A3E', text: '#FFFFFF' },
      grafite: { bg: '#2D2D2D', card: '#3D3D3D', text: '#FFFFFF' },
      pink: { bg: '#FFE4EC', card: '#FFFFFF', text: '#1A1A1A' },
    };
    return themeColors[previewTheme];
  };

  const loadContacts = useCallback(async () => {
    if (!user) return;

    const { data, error } = await supabase
      .from('contacts')
      .select(`
        *,
        contact:profiles!contacts_contact_id_fkey (
          id,
          username,
          display_name,
          avatar_url
        )
      `)
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (!error && data) {
      setContacts(data as Contact[]);
    }
    setLoading(false);
  }, [user]);

  useEffect(() => {
    loadContacts();
  }, [loadContacts]);

  useEffect(() => {
    const searchUsers = async () => {
      if (!searchQuery.trim() || searchQuery.length < 2 || !user) {
        setSearchResults([]);
        return;
      }

      setSearching(true);

      const searchTerm = searchQuery.replace('@', '').toLowerCase();

      const { data, error } = await supabase
        .rpc('search_users_by_username', {
          search_term: searchTerm,
          exclude_user_id: user.id
        });

      if (!error && data) {
        setSearchResults(data as SearchedUser[]);
      } else {
        setSearchResults([]);
      }
      setSearching(false);
    };

    const debounce = setTimeout(searchUsers, 300);
    return () => clearTimeout(debounce);
  }, [searchQuery, user]);

  const addContact = async (contactId: string) => {
    if (!user) return;

    const { error } = await supabase.from('contacts').insert({
      user_id: user.id,
      contact_id: contactId,
    });

    if (!error) {
      loadContacts();
      setSearchQuery('');
      setSearchResults([]);
    }
  };

  const deleteContact = async (id: string) => {
    await supabase.from('contacts').delete().eq('id', id);
    loadContacts();
  };

  const contactIds = contacts.map(c => c.contact_id);

  return (
    <View style={styles.container}>
      {/* Slogan Prompt Modal */}
      <Modal visible={showSloganPrompt} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.languageModalContent}>
            <Text style={styles.languageModalTitle}>{t('translateSloganTitle')}</Text>
            <Text style={styles.sloganPromptMessage}>{t('translateSloganMessage')}</Text>
            
            <View style={styles.sloganPromptButtons}>
              <Pressable
                style={[styles.sloganButton, styles.sloganButtonSecondary]}
                onPress={() => confirmLanguageChange(false)}
              >
                <Text style={styles.sloganButtonTextSecondary}>{t('keepOriginal')}</Text>
                <Text style={styles.sloganButtonHint}>Go Don't Go</Text>
              </Pressable>
              
              <Pressable
                style={[styles.sloganButton, styles.sloganButtonPrimary]}
                onPress={() => confirmLanguageChange(true)}
              >
                <Text style={styles.sloganButtonTextPrimary}>{t('translate')}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Language Modal */}
      <Modal visible={showLanguageModal} transparent animationType="none">
        <View style={styles.modalOverlay}>
          <View style={styles.languageModalContent}>
            <Text style={styles.languageModalTitle}>{t('selectLanguage')}</Text>
            
            {(['pt', 'en', 'es'] as Language[]).map((lang) => (
              <Pressable
                key={lang}
                style={[
                  styles.languageOption,
                  language === lang && styles.languageOptionActive,
                ]}
                onPress={() => {
                  setLanguage(lang);
                  setShowLanguageModal(false);
                }}
              >
                <Text style={styles.languageOptionText}>{languageNames[lang]}</Text>
                {language === lang && <Check size={20} color="#4CAF50" />}
              </Pressable>
            ))}
            
            <Pressable
              style={styles.languageCloseButton}
              onPress={() => setShowLanguageModal(false)}
            >
              <Text style={styles.languageCloseText}>{t('cancel')}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Theme Modal - Preview em tempo real */}
      <Modal visible={showThemeModal} transparent animationType="none">
        <View style={[styles.modalOverlay, { backgroundColor: getPreviewColors().bg }]}>
          <View style={[styles.languageModalContent, { backgroundColor: getPreviewColors().card }]}>
            <Text style={[styles.languageModalTitle, { color: getPreviewColors().text }]}>{t("theme") || "Tema"}</Text>
            
            {themeOptions.map((opt) => (
              <Pressable
                key={opt.key}
                style={[
                  styles.languageOption,
                  { backgroundColor: previewTheme === opt.key ? 'rgba(76, 175, 80, 0.2)' : 'rgba(128,128,128,0.2)' },
                  previewTheme === opt.key && styles.languageOptionActive,
                ]}
                onPress={() => {
                  setPreviewTheme(opt.key);
                }}
              >
                <View style={styles.themeOptionRow}>
                  <View style={[styles.themeColorDot, { backgroundColor: opt.color }]} />
                  <Text style={[styles.languageOptionText, { color: getPreviewColors().text }]}>{opt.label}</Text>
                </View>
                {previewTheme === opt.key && <Check size={20} color="#4CAF50" />}
              </Pressable>
            ))}
            
            {/* Botão Confirmar */}
            <Pressable
              style={[styles.confirmThemeButton]}
              onPress={() => {
                setTheme(previewTheme);
                setShowThemeModal(false);
              }}
            >
              <Text style={styles.confirmThemeButtonText}>✓ {t("confirm") || "Confirmar"}</Text>
            </Pressable>
            
            <Pressable
              style={styles.languageCloseButton}
              onPress={() => {
                setPreviewTheme(theme); // Resetar preview
                setShowThemeModal(false);
              }}
            >
              <Text style={[styles.languageCloseText, { color: getPreviewColors().text, opacity: 0.6 }]}>{t("cancel")}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <ArrowLeft size={24} color="#FFF" />
        </Pressable>
        <Text style={styles.title}>{t('settings')}</Text>
      </View>

      {/* Language Selector */}
      <Pressable
        style={styles.languageSelector}
        onPress={() => setShowLanguageModal(true)}
      >
        <View style={styles.languageSelectorLeft}>
          <Globe size={20} color="#4CAF50" />
          <Text style={styles.languageSelectorLabel}>{t('language')}</Text>
        </View>
        <View style={styles.languageSelectorRight}>
          <Text style={styles.languageSelectorValue}>{languageNames[language]}</Text>
        </View>
      </Pressable>

      {/* Theme Selector */}
      <Pressable
        style={styles.languageSelector}
        onPress={openThemeModal}
      >
        <View style={styles.languageSelectorLeft}>
          <Text style={{ fontSize: 20 }}>🎨</Text>
          <Text style={styles.languageSelectorLabel}>{t("theme") || "Tema"}</Text>
        </View>
        <View style={styles.languageSelectorRight}>
          <View style={[styles.themeColorDot, { backgroundColor: themeOptions.find(o => o.key === theme)?.color }]} />
          <Text style={styles.languageSelectorValue}>{themeOptions.find(o => o.key === theme)?.label}</Text>
        </View>
      </Pressable>

      {/* Sound Toggle */}
      <View style={styles.languageSelector}>
        <View style={styles.languageSelectorLeft}>
          <Volume2 size={20} color="#4CAF50" />
          <Text style={styles.languageSelectorLabel}>{t("sounds") || "Sons"}</Text>
        </View>
        <Switch
          value={soundEnabled}
          onValueChange={(value) => {
            setSoundEnabled(value);
            if (value) {
              playSound('tap');
            }
          }}
          trackColor={{ false: '#333', true: '#4CAF50' }}
          thumbColor={soundEnabled ? '#FFF' : '#888'}
        />
      </View>

      <View style={styles.divider} />

      <Text style={styles.sectionHeader}>{t('priorityContacts')}</Text>

      <View style={styles.searchContainer}>
        <View style={styles.searchInputWrapper}>
          <AtSign size={20} color="#666" />
          <TextInput
            style={styles.searchInput}
            placeholder={t('searchByUsername')}
            placeholderTextColor="#666"
            value={searchQuery}
            onChangeText={setSearchQuery}
            autoCapitalize="none"
            autoCorrect={false}
          />
          {searching && <ActivityIndicator size="small" color="#4CAF50" />}
          {!searching && searchQuery.length > 0 && (
            <Pressable onPress={() => setSearchQuery('')}>
              <Text style={styles.clearButton}>Clear</Text>
            </Pressable>
          )}
        </View>
      </View>

      {searchResults.length > 0 && (
        <View style={styles.searchResultsContainer}>
          <Text style={styles.sectionTitle}>Search Results</Text>
          {searchResults.map((result) => (
            <SearchResultCard
              key={result.id}
              user={result}
              onAdd={() => addContact(result.id)}
              isAdded={contactIds.includes(result.id)}
            />
          ))}
        </View>
      )}

      {searchQuery.length >= 2 && searchResults.length === 0 && !searching && (
        <View style={styles.noResults}>
          <Search size={32} color="#444" />
          <Text style={styles.noResultsText}>No users found with "@{searchQuery.replace('@', '')}"</Text>
        </View>
      )}

      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
        {loading ? (
          <ActivityIndicator size="large" color="#4CAF50" style={styles.loader} />
        ) : contacts.length === 0 ? (
          <View style={styles.emptyState}>
            <Users size={48} color="#333" />
            <Text style={styles.emptyTitle}>No contacts yet</Text>
            <Text style={styles.emptySubtitle}>
              Search for friends by @username to add them
            </Text>
          </View>
        ) : (
          <>
            <Text style={styles.sectionTitle}>Your Contacts ({contacts.length})</Text>
            {contacts.map((contact) => (
              <ContactCard
                key={contact.id}
                contact={contact}
                onDelete={() => deleteContact(contact.id)}
              />
            ))}
          </>
        )}
      </ScrollView>

      <View style={styles.divider} />

      {/* Logout Button */}
      <Pressable
        style={styles.logoutButton}
        onPress={async () => {
          try {
            await supabase.auth.signOut();
            router.replace('/login');
          } catch (err) {
            console.error('Logout error:', err);
          }
        }}
      >
        <Text style={styles.logoutButtonText}>{t('logout') || 'Sair'}</Text>
      </Pressable>

      <View style={styles.noteContainer}>
        <Text style={styles.noteText}>
          {contacts.filter(c => c.is_mutual).length > 0 && (
            <Users size={12} color="#4CAF50" />
          )}
          {' '}Mutual contacts are highlighted with a badge.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0D0D0D',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 60,
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  backButton: {
    padding: 8,
    marginRight: 12,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: '#FFF',
    letterSpacing: 1,
  },
  languageSelector: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#1A1A1A',
    marginHorizontal: 20,
    padding: 16,
    borderRadius: 12,
  },
  languageSelectorLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  languageSelectorLabel: {
    fontSize: 16,
    color: '#FFF',
    fontWeight: '600',
  },
  languageSelectorRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  languageSelectorValue: {
    fontSize: 14,
    color: '#888',
  },
  divider: {
    height: 1,
    backgroundColor: '#2A2A2A',
    marginHorizontal: 20,
    marginVertical: 16,
  },
  sectionHeader: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFF',
    marginHorizontal: 20,
    marginBottom: 12,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.8)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  languageModalContent: {
    backgroundColor: '#1A1A1A',
    borderRadius: 20,
    padding: 24,
    width: '80%',
  },
  languageModalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#FFF',
    textAlign: 'center',
    marginBottom: 20,
  },
  languageOption: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderRadius: 12,
    marginBottom: 8,
    backgroundColor: '#2A2A2A',
  },
  languageOptionActive: {
    backgroundColor: 'rgba(76, 175, 80, 0.2)',
    borderWidth: 1,
    borderColor: '#4CAF50',
  },
  languageOptionText: {
    fontSize: 18,
    color: '#FFF',
  },
  languageCloseButton: {
    marginTop: 12,
    padding: 14,
    alignItems: 'center',
  },
  languageCloseText: {
    fontSize: 16,
    color: '#888',
  },
  sloganPromptMessage: {
    fontSize: 16,
    color: '#AAA',
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 22,
  },
  sloganPromptButtons: {
    gap: 12,
  },
  sloganButton: {
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  sloganButtonPrimary: {
    backgroundColor: '#4CAF50',
  },
  sloganButtonSecondary: {
    backgroundColor: '#2A2A2A',
    borderWidth: 1,
    borderColor: '#444',
  },
  sloganButtonTextPrimary: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
  sloganButtonTextSecondary: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '600',
  },
  sloganButtonHint: {
    color: '#888',
    fontSize: 12,
    marginTop: 4,
  },
  searchContainer: {
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  searchInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1A1A1A',
    borderRadius: 12,
    paddingHorizontal: 16,
    gap: 10,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 14,
    fontSize: 16,
    color: '#FFF',
  },
  clearButton: {
    color: '#666',
    fontSize: 14,
  },
  searchResultsContainer: {
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#666',
    marginBottom: 12,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  searchResultCard: {
    backgroundColor: '#1A1A1A',
    borderRadius: 16,
    padding: 16,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  addContactButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(76, 175, 80, 0.15)',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 20,
  },
  addContactText: {
    color: '#4CAF50',
    fontSize: 14,
    fontWeight: '600',
  },
  prioritySelectRow: {
    flexDirection: 'row',
    gap: 8,
  },
  prioritySelectButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(76, 175, 80, 0.15)',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 20,
  },
  addedText: {
    color: '#4CAF50',
    fontSize: 14,
    fontWeight: '600',
  },
  noResults: {
    alignItems: 'center',
    padding: 32,
    gap: 12,
  },
  noResultsText: {
    color: '#666',
    fontSize: 14,
  },
  legendContainer: {
    backgroundColor: '#1A1A1A',
    marginHorizontal: 20,
    padding: 16,
    borderRadius: 16,
    marginBottom: 16,
  },
  legendTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#666',
    marginBottom: 12,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  legendItems: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  legendLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFF',
  },
  legendDesc: {
    fontSize: 11,
    color: '#666',
  },
  scrollView: {
    flex: 1,
    paddingHorizontal: 20,
  },
  loader: {
    marginTop: 40,
  },
  emptyState: {
    alignItems: 'center',
    paddingTop: 40,
    gap: 12,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#666',
  },
  emptySubtitle: {
    fontSize: 14,
    color: '#444',
    textAlign: 'center',
  },
  contactCard: {
    backgroundColor: '#1A1A1A',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  contactInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  contactIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#2A2A2A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactText: {
    flex: 1,
  },
  contactNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  contactName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFF',
  },
  mutualBadge: {
    backgroundColor: 'rgba(76, 175, 80, 0.2)',
    padding: 4,
    borderRadius: 10,
  },
  contactUsername: {
    fontSize: 13,
    color: '#4CAF50',
    marginTop: 2,
  },
  prioritySelector: {
    flexDirection: 'row',
    gap: 8,
    marginRight: 12,
  },
  priorityButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  priorityButtonActive: {
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  priorityDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  deleteButton: {
    padding: 8,
  },
  noteContainer: {
    padding: 20,
    paddingBottom: 40,
  },
  noteText: {
    fontSize: 12,
    color: '#666',
    textAlign: 'center',
    lineHeight: 18,
  },
  logoutButton: {
    backgroundColor: '#F44336',
    marginHorizontal: 20,
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 16,
  },
  logoutButtonText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
  themeOptionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  themeColorDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.3)",
  },
  confirmThemeButton: {
    backgroundColor: '#4CAF50',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 16,
  },
  confirmThemeButtonText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
});
