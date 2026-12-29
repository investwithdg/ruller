import React, { useState } from "react";
import { View, Text, Pressable, ScrollView, Alert } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Linking from "expo-linking";
import { useAuth } from "../../lib/auth-context";
import { type UserRole } from "../../lib/brand-config";
import { WhiteLabelModal } from "../../components/WhiteLabelModal";
import { OnboardingWizardModal } from "../../components/OnboardingWizardModal";
import { BrandHeader } from "../../components/BrandHeader";

const ROLE_OPTIONS: {
  role: UserRole;
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  {
    role: "recipient",
    title: "Customer",
    subtitle: "Book deliveries & live tracking",
    icon: "cube-outline",
  },
  {
    role: "dispatcher",
    title: "Dispatch",
    subtitle: "Assign drivers & manage queue",
    icon: "map-outline",
  },
  {
    role: "driver",
    title: "Driver",
    subtitle: "Active stops & photo POD",
    icon: "car-sport-outline",
  },
  {
    role: "admin",
    title: "Business Hub",
    subtitle: "Profits, HubSpot & rates",
    icon: "layers-outline",
  },
];

/**
 * Calm iOS-Settings Account Screen
 *
 * Strictly 3 quiet indented-hairline groups:
 * 1. Workspace Role (Role Switcher + Role-Lock Mode)
 * 2. Tools & Branding (Brand Studio, Tour & Setup, 30s Demo Run)
 * 3. Support & Account (Call Dispatch, Legal, Sign Out, Delete Account)
 */
export default function ProfileScreen() {
  const {
    userEmail,
    activeRole,
    brandConfig,
    isRoleLocked,
    toggleRoleLock,
    startLiveRunSimulation,
    setActiveRole,
    signOut,
    deleteOwnAccount,
  } = useAuth();
  const [whiteLabelModalOpen, setWhiteLabelModalOpen] = useState(false);
  const [guideModalOpen, setGuideModalOpen] = useState(false);

  function handleConfirmDeleteAccount() {
    Alert.alert(
      "Delete Account Permanently?",
      "This permanently removes your profile and revokes access immediately. This cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete My Account",
          style: "destructive",
          onPress: async () => {
            const res = await deleteOwnAccount();
            if (res.error) {
              Alert.alert("Error", res.error);
            } else {
              Alert.alert("Account Deleted", "Your account has been removed.");
            }
          },
        },
      ]
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-white" edges={["top"]}>
      <BrandHeader
        title="Account"
        subtitle={userEmail || brandConfig.companyName}
      />

      <ScrollView
        className="flex-1 bg-white"
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Group 1: Active View / Role */}
        <View className="mt-5">
          <Text className="text-xs font-bold uppercase tracking-wider text-[#71717A] mb-2">
            Workspace View
          </Text>

          {ROLE_OPTIONS.map((item, idx) => {
            const selected = activeRole === item.role;
            return (
              <View key={item.role}>
                {idx > 0 ? (
                  <View className="ml-[50px] h-[1px] bg-[#F4F4F5]" />
                ) : null}
                <Pressable
                  onPress={() => setActiveRole(item.role)}
                  className="py-3 flex-row items-center justify-between active:opacity-75"
                >
                  <View className="flex-row items-center gap-3 flex-1 pr-2">
                    <View
                      style={
                        selected
                          ? { backgroundColor: brandConfig.theme.primary }
                          : { backgroundColor: "#F4F4F5" }
                      }
                      className="w-9 h-9 rounded-xl items-center justify-center"
                    >
                      <Ionicons
                        name={item.icon}
                        size={17}
                        color={selected ? "#FFFFFF" : "#09090B"}
                      />
                    </View>
                    <View className="flex-1">
                      <Text className="text-[15px] font-semibold text-[#09090B]">
                        {item.title}
                      </Text>
                      <Text className="text-xs text-[#71717A]">
                        {item.subtitle}
                      </Text>
                    </View>
                  </View>
                  <Ionicons
                    name={selected ? "checkmark-circle" : "chevron-forward"}
                    size={19}
                    color={selected ? brandConfig.theme.primary : "#D4D4D8"}
                  />
                </Pressable>
              </View>
            );
          })}

          <View className="ml-[50px] h-[1px] bg-[#F4F4F5]" />

          <Pressable
            onPress={toggleRoleLock}
            className="py-3 flex-row items-center justify-between active:opacity-75"
          >
            <View className="flex-row items-center gap-3 flex-1 pr-2">
              <View className="w-9 h-9 rounded-xl bg-[#F4F4F5] items-center justify-center">
                <Ionicons
                  name={isRoleLocked ? "lock-closed-outline" : "lock-open-outline"}
                  size={17}
                  color="#09090B"
                />
              </View>
              <View className="flex-1">
                <Text className="text-[15px] font-semibold text-[#09090B]">
                  {isRoleLocked ? "Production Lock: On" : "Evaluation Mode: All Tabs"}
                </Text>
                <Text className="text-xs text-[#71717A]">
                  {isRoleLocked
                    ? "Hides other roles from bottom navigation"
                    : "Tap to lock navigation to current role"}
                </Text>
              </View>
            </View>
            <Text
              style={{ color: brandConfig.theme.primary }}
              className="text-xs font-bold"
            >
              {isRoleLocked ? "Unlock" : "Lock"}
            </Text>
          </Pressable>
        </View>

        <View className="h-[1px] bg-[#F4F4F5] my-4" />

        {/* Group 2: Tools & Branding (Progressive Disclosure) */}
        <View>
          <Text className="text-xs font-bold uppercase tracking-wider text-[#71717A] mb-2">
            Tools & Branding
          </Text>

          <Pressable
            onPress={() => setWhiteLabelModalOpen(true)}
            className="py-3 flex-row items-center justify-between active:opacity-75"
          >
            <View className="flex-row items-center gap-3 flex-1 pr-2">
              <View className="w-9 h-9 rounded-xl bg-[#F4F4F5] items-center justify-center">
                <Ionicons name="color-palette-outline" size={17} color="#09090B" />
              </View>
              <View className="flex-1">
                <Text className="text-[15px] font-semibold text-[#09090B]">
                  Brand Studio
                </Text>
                <Text className="text-xs text-[#71717A]">
                  Active: {brandConfig.companyName}
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#D4D4D8" />
          </Pressable>

          <View className="ml-[50px] h-[1px] bg-[#F4F4F5]" />

          <Pressable
            onPress={() => setGuideModalOpen(true)}
            className="py-3 flex-row items-center justify-between active:opacity-75"
          >
            <View className="flex-row items-center gap-3 flex-1 pr-2">
              <View className="w-9 h-9 rounded-xl bg-[#F4F4F5] items-center justify-center">
                <Ionicons name="compass-outline" size={17} color="#09090B" />
              </View>
              <View className="flex-1">
                <Text className="text-[15px] font-semibold text-[#09090B]">
                  App Tour & Setup Wizard
                </Text>
                <Text className="text-xs text-[#71717A]">
                  Walkthrough and 4-step fleet onboarding
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#D4D4D8" />
          </Pressable>

          <View className="ml-[50px] h-[1px] bg-[#F4F4F5]" />

          <Pressable
            onPress={() => startLiveRunSimulation()}
            className="py-3 flex-row items-center justify-between active:opacity-75"
          >
            <View className="flex-row items-center gap-3 flex-1 pr-2">
              <View className="w-9 h-9 rounded-xl bg-[#F4F4F5] items-center justify-center">
                <Ionicons name="play-outline" size={17} color="#09090B" />
              </View>
              <View className="flex-1">
                <Text className="text-[15px] font-semibold text-[#09090B]">
                  Run 30-Sec Live Demo
                </Text>
                <Text className="text-xs text-[#71717A]">
                  Simulate a delivery from booking to POD
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#D4D4D8" />
          </Pressable>
        </View>

        <View className="h-[1px] bg-[#F4F4F5] my-4" />

        {/* Group 3: Support, Legal & Account */}
        <View>
          <Pressable
            onPress={() =>
              Linking.openURL(`tel:${brandConfig.supportPhone}`).catch(() => {})
            }
            className="py-3 flex-row items-center justify-between active:opacity-75"
          >
            <View className="flex-row items-center gap-3">
              <View className="w-9 h-9 rounded-xl bg-[#F4F4F5] items-center justify-center">
                <Ionicons name="call-outline" size={17} color="#09090B" />
              </View>
              <Text className="text-[15px] font-semibold text-[#09090B]">
                Dispatch Support ({brandConfig.supportPhone})
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#D4D4D8" />
          </Pressable>

          <View className="flex-row gap-2.5 mt-4">
            <Pressable
              onPress={() => Linking.openURL(brandConfig.privacyPolicyUrl)}
              className="flex-1 bg-[#F4F4F5] rounded-2xl py-3 items-center"
            >
              <Text className="text-xs font-semibold text-[#52525B]">
                Privacy Policy
              </Text>
            </Pressable>
            <Pressable
              onPress={() => Linking.openURL(brandConfig.termsOfServiceUrl)}
              className="flex-1 bg-[#F4F4F5] rounded-2xl py-3 items-center"
            >
              <Text className="text-xs font-semibold text-[#52525B]">
                Terms of Service
              </Text>
            </Pressable>
          </View>

          <Pressable
            onPress={signOut}
            className="bg-[#09090B] rounded-2xl py-3.5 items-center justify-center flex-row gap-2 mt-3"
          >
            <Ionicons name="log-out-outline" size={18} color="#FFFFFF" />
            <Text className="text-sm font-bold text-white">Sign Out</Text>
          </Pressable>

          <Pressable
            onPress={handleConfirmDeleteAccount}
            className="py-3.5 items-center justify-center mt-1"
          >
            <Text className="text-xs font-bold text-[#E11D48]">
              Delete Account
            </Text>
          </Pressable>
        </View>
      </ScrollView>

      <WhiteLabelModal
        visible={whiteLabelModalOpen}
        onClose={() => setWhiteLabelModalOpen(false)}
      />
      <OnboardingWizardModal
        visible={guideModalOpen}
        onClose={() => setGuideModalOpen(false)}
      />
    </SafeAreaView>
  );
}
