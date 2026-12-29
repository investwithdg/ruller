import React, { useEffect } from "react";
import { View, Text, Pressable, ActivityIndicator } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../lib/auth-context";

/**
 * Deep-link return handler for HubSpot OAuth 2.0 callback:
 * Catches `rulleros://hubspot-connected?hubspot=connected&hubDomain=...`
 * (and Expo Go / Web equivalents), persists the connected state, and routes
 * cleanly back into the Admin / Integrations hub without hitting Unmatched Route.
 */
export default function HubSpotConnectedScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    hubspot?: string;
    hubDomain?: string;
    tenant?: string;
  }>();
  const { crmSettings, updateCrmSettings, updateOnboardingState, brandConfig } =
    useAuth();

  const isConnected = params.hubspot === "connected";
  const hubDomain =
    typeof params.hubDomain === "string" ? params.hubDomain : "";

  useEffect(() => {
    let active = true;

    async function finalize() {
      if (isConnected) {
        await updateCrmSettings({
          ...crmSettings,
          mode: "hubspot_deals",
          hubspotConnected: true,
          hubspotHubDomain: hubDomain || crmSettings.hubspotHubDomain || "",
          lastSyncStatus: hubDomain
            ? `HubSpot OAuth Connected (${hubDomain})`
            : "HubSpot OAuth Connected",
        });
        updateOnboardingState({ dataOrCrmConnected: true });
      }

      setTimeout(() => {
        if (active) {
          router.replace("/(app)/admin?tab=connect");
        }
      }, 900);
    }

    void finalize();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isConnected, hubDomain]);

  return (
    <View className="flex-1 bg-[#09090B] items-center justify-center px-6">
      <View className="w-full max-w-sm bg-[#18181B] border border-white/10 rounded-3xl p-6 items-center gap-3">
        <View
          className={`w-14 h-14 rounded-full items-center justify-center ${
            isConnected ? "bg-emerald-500/20" : "bg-white/10"
          }`}
        >
          <Ionicons
            name={isConnected ? "checkmark-circle" : "link-outline"}
            size={30}
            color={isConnected ? "#34D399" : "#FFFFFF"}
          />
        </View>

        <Text className="text-xs font-extrabold uppercase tracking-widest text-white/60">
          Rüller OS × HubSpot
        </Text>

        <Text className="text-xl font-bold text-white text-center">
          {isConnected ? "HubSpot Connected!" : "Returning to Rüller OS"}
        </Text>

        <Text className="text-xs text-[#A1A1AA] text-center leading-5">
          {isConnected
            ? `Linked to ${hubDomain || "your HubSpot portal"}. Taking you back to Hub so you can pull your Contacts & Companies.`
            : "Taking you back to your Integrations hub..."}
        </Text>

        <ActivityIndicator
          size="small"
          color={brandConfig.theme.primary}
          style={{ marginTop: 4 }}
        />

        <Pressable
          onPress={() => router.replace("/(app)/admin?tab=connect")}
          style={{ backgroundColor: brandConfig.theme.primary }}
          className="w-full h-11 rounded-xl items-center justify-center mt-2"
        >
          <Text className="text-xs font-bold text-white">
            Open HubSpot Connect →
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
