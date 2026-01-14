import { useState, useEffect } from 'react';
import { View, Text, TextInput, StyleSheet, ScrollView, Pressable, Alert, Share, Platform, Image } from 'react-native';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import * as Linking from 'expo-linking';
import { ArrowLeft, Plus, X, LogOut, User, AtSign, Share2, Copy } from 'lucide-react-native';
import { useAuth } from '@/contexts/AuthContext';

const copyToClipboard = async (text: string) => {
  if (Platform.OS === 'web' && navigator.clipboard) {
    await navigator.clipboard.writeText(text);
  }
};

function QRCodeImage({ value, size }: { value: string; size: number }) {
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(value)}&bgcolor=FFFFFF&color=0D0D0D&margin=0`;
  return (
    <Image
      source={{ uri: qrUrl }}
      style={{ width: size, height: size }}
      resizeMode="contain"
    />
  );
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

function GlossyButton({ title, onPress, variant = 'primary' }: { title: string; onPress: () => void; variant?: 'primary' | 'danger' }) {
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const colors = variant === 'primary'
    ? ['#4CAF50', '#43A047', '#388E3C']
    : ['#F44336', '#E53935', '#C62828'];

  return (
    <AnimatedPressable
      onPressIn={() => { scale.value = withSpring(0.96); }}
      onPressOut={() => { scale.value = withSpring(1); }}
      onPress={onPress}
      style={[styles.buttonWrapper, animatedStyle]}
    >
      <LinearGradient
        colors={colors}
        style={styles.button}
      >
        <View style={styles.buttonShine} />
        <Text style={styles.buttonText}>{title}</Text>
      </LinearGradient>
    </AnimatedPressable>
  );
}

export default function ProfileScreen() {
  const router = useRouter();
  const { user, profile, updateProfile, signOut } = useAuth();
  const [displayName, setDisplayName] = useState(profile?.display_name || '');
  const [contacts, setContacts] = useState<string[]>(profile?.priority_contacts || []);
  const [newContact, setNewContact] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.display_name || '');
      setContacts(profile.priority_contacts || []);
    }
  }, [profile]);

  const handleAddContact = () => {
    if (!newContact.trim()) return;
    if (contacts.includes(newContact.trim())) {
      Alert.alert('Duplicate', 'This contact already exists');
      return;
    }
    setContacts([...contacts, newContact.trim()]);
    setNewContact('');
  };

  const handleRemoveContact = (index: number) => {
    setContacts(contacts.filter((_, i) => i !== index));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await updateProfile({
        display_name: displayName,
        priority_contacts: contacts,
      });
      Alert.alert('Saved', 'Your profile has been updated');
    } catch (err) {
      Alert.alert('Error', 'Failed to save profile');
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    Alert.alert(
      'Sign Out',
      'Are you sure you want to sign out?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign Out',
          style: 'destructive',
          onPress: async () => {
            await signOut();
            router.replace('/login');
          },
        },
      ]
    );
  };

  const getProfileDeepLink = () => {
    return Linking.createURL(`user/${profile?.username}`);
  };

  const handleCopyUsername = async () => {
    if (profile?.username) {
      await copyToClipboard(`@${profile.username}`);
      Alert.alert('Copied!', `@${profile.username} copied to clipboard`);
    }
  };

  const handleShareProfile = async () => {
    if (!profile?.username) return;
    try {
      const deepLink = getProfileDeepLink();
      await Share.share({
        message: `Find me on GDG! @${profile.username}\n\n${deepLink}`,
        url: Platform.OS === 'ios' ? deepLink : undefined,
      });
    } catch (error) {
      console.error(error);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <ArrowLeft size={24} color="#FFFFFF" />
        </Pressable>
        <Text style={styles.title}>Profile</Text>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.avatarSection}>
          <View style={styles.avatar}>
            <User size={48} color="#4CAF50" />
          </View>
          {profile?.username && (
            <View style={styles.usernameRow}>
              <AtSign size={18} color="#4CAF50" />
              <Text style={styles.username}>{profile.username}</Text>
            </View>
          )}
          <Text style={styles.userType}>
            {user?.is_anonymous ? 'Anonymous User' : 'Authenticated User'}
          </Text>
        </View>

        {profile?.username && (
          <View style={styles.qrSection}>
            <Text style={styles.qrTitle}>Your GDG QR Code</Text>
            <Text style={styles.qrSubtitle}>Others can scan to find you</Text>

            <View style={styles.qrContainer}>
              <QRCodeImage value={getProfileDeepLink()} size={180} />
            </View>

            <View style={styles.shareRow}>
              <Pressable style={styles.shareButton} onPress={handleCopyUsername}>
                <Copy size={18} color="#FFFFFF" />
                <Text style={styles.shareButtonText}>Copy</Text>
              </Pressable>
              <Pressable style={[styles.shareButton, styles.shareButtonPrimary]} onPress={handleShareProfile}>
                <Share2 size={18} color="#FFFFFF" />
                <Text style={styles.shareButtonText}>Share</Text>
              </Pressable>
            </View>
          </View>
        )}

        <View style={styles.form}>
          <Text style={styles.label}>Display Name</Text>
          <TextInput
            style={styles.input}
            placeholder="Your name"
            placeholderTextColor="#4C4C4C"
            value={displayName}
            onChangeText={setDisplayName}
          />

          <Text style={styles.label}>Priority Contacts</Text>
          <Text style={styles.hint}>
            People you frequently coordinate with
          </Text>

          <View style={styles.contactInputRow}>
            <TextInput
              style={[styles.input, styles.contactInput]}
              placeholder="Add contact name"
              placeholderTextColor="#4C4C4C"
              value={newContact}
              onChangeText={setNewContact}
              onSubmitEditing={handleAddContact}
            />
            <Pressable style={styles.addButton} onPress={handleAddContact}>
              <Plus size={20} color="#FFFFFF" />
            </Pressable>
          </View>

          {contacts.length > 0 && (
            <View style={styles.contactsList}>
              {contacts.map((contact, index) => (
                <View key={index} style={styles.contactChip}>
                  <Text style={styles.contactName}>{contact}</Text>
                  <Pressable onPress={() => handleRemoveContact(index)}>
                    <X size={16} color="#F44336" />
                  </Pressable>
                </View>
              ))}
            </View>
          )}

          <GlossyButton
            title={saving ? 'SAVING...' : 'SAVE PROFILE'}
            onPress={handleSave}
          />
        </View>

        <View style={styles.dangerZone}>
          <Pressable style={styles.signOutButton} onPress={handleSignOut}>
            <LogOut size={20} color="#F44336" />
            <Text style={styles.signOutText}>Sign Out</Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0D0D0D',
    paddingTop: 60,
  },
  header: {
    paddingHorizontal: 24,
    marginBottom: 24,
  },
  backButton: {
    marginBottom: 16,
    padding: 4,
  },
  title: {
    fontSize: 32,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 1,
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
  },
  avatarSection: {
    alignItems: 'center',
    marginBottom: 24,
  },
  avatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: '#1A1A1A',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: '#4CAF50',
    marginBottom: 12,
  },
  usernameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 6,
  },
  username: {
    fontSize: 20,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  userType: {
    fontSize: 14,
    color: '#6C6C6C',
  },
  qrSection: {
    backgroundColor: '#1A1A1A',
    borderRadius: 24,
    padding: 24,
    marginBottom: 24,
    alignItems: 'center',
  },
  qrTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  qrSubtitle: {
    fontSize: 13,
    color: '#6C6C6C',
    marginBottom: 20,
  },
  qrContainer: {
    backgroundColor: '#FFFFFF',
    padding: 16,
    borderRadius: 16,
    marginBottom: 20,
  },
  shareRow: {
    flexDirection: 'row',
    gap: 12,
  },
  shareButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#2A2A2A',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
  },
  shareButtonPrimary: {
    backgroundColor: '#4CAF50',
  },
  shareButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  form: {
    backgroundColor: '#1A1A1A',
    borderRadius: 24,
    padding: 24,
    marginBottom: 24,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#8C8C8C',
    marginBottom: 8,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  hint: {
    fontSize: 13,
    color: '#4C4C4C',
    marginBottom: 12,
  },
  input: {
    backgroundColor: '#0D0D0D',
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 18,
    fontSize: 16,
    color: '#FFFFFF',
    marginBottom: 18,
    borderWidth: 1,
    borderColor: '#2A2A2A',
  },
  contactInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  contactInput: {
    flex: 1,
    marginBottom: 0,
  },
  addButton: {
    backgroundColor: '#4CAF50',
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactsList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 16,
    marginBottom: 24,
  },
  contactChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#2A2A2A',
    paddingVertical: 8,
    paddingLeft: 14,
    paddingRight: 10,
    borderRadius: 20,
    gap: 8,
  },
  contactName: {
    fontSize: 14,
    color: '#FFFFFF',
  },
  buttonWrapper: {
    borderRadius: 16,
    marginTop: 8,
    shadowColor: '#4CAF50',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
  },
  button: {
    paddingVertical: 18,
    paddingHorizontal: 24,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  buttonShine: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '50%',
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 2,
  },
  dangerZone: {
    marginBottom: 40,
  },
  signOutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(244, 67, 54, 0.3)',
  },
  signOutText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#F44336',
  },
});
