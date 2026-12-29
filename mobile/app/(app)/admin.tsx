import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  Alert,
  Modal,
} from "react-native";
import * as Linking from "expo-linking";
import { useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../../lib/auth-context";
import { VERTICAL_TEMPLATES } from "../../lib/brand-config";
import { BrandHeader } from "../../components/BrandHeader";
import {
  calculateDeliveryQuote,
  type VehicleClass,
} from "../../lib/pricing-engine";
import {
  SAMPLE_CSV_TEMPLATES,
  fetchHubSpotConnectionStatus,
  getHubSpotOAuthStartUrl,
  pullHubSpotClientsCsv,
  type OpsImportDatasetType,
} from "../../lib/ops-data-portability";

type AdminTab = "overview" | "connect" | "rates";

/**
 * Stripe Dashboard iOS–Inspired Business Hub
 *
 * 3 Calm Tabs (Zero Clutter, Progressive Disclosure):
 * 1. Overview — Net Profit Hero, 3-line ledger, Fleet Team list (+ Add Driver modal)
 * 2. Connect  — 1-Click HubSpot OAuth + Pull Contacts + Reply-To Email + Share Links
 * 3. Rates    — Base Fee, Per-Mile, Minimum, Driver Split + Live 15-mi Preview
 */
export default function AdminScreen() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const {
    orders,
    drivers,
    brandConfig,
    pricingRules,
    crmSettings,
    updatePricingRules,
    addFleetDriver,
    updateCrmSettings,
    sendDriverInviteLink,
    shareCustomerBookingLink,
    importOpsDataset,
    exportLedgerCsv,
  } = useAuth();

  const [selectedTab, setSelectedTab] = useState<AdminTab | null>(null);
  const routeTab: AdminTab =
    params.tab === "connect" || params.tab === "rates"
      ? params.tab
      : "overview";
  const tab: AdminTab = selectedTab ?? routeTab;
  const setTab = setSelectedTab;

  // HubSpot & Email Connect state
  const [hubspotConnected, setHubspotConnected] = useState<boolean>(
    Boolean(crmSettings.hubspotConnected)
  );
  const [hubspotDomain, setHubspotDomain] = useState<string>(
    crmSettings.hubspotHubDomain || ""
  );
  const [replyToEmail, setReplyToEmail] = useState<string>(
    crmSettings.notificationReplyToEmail || brandConfig.supportEmail || ""
  );
  const [hubspotToken, setHubspotToken] = useState<string>(
    crmSettings.hubspotPrivateAppToken || ""
  );
  const [showAdvancedHubSpot, setShowAdvancedHubSpot] = useState(false);
  const [showCsvDrawer, setShowCsvDrawer] = useState(false);
  const [syncingHubSpot, setSyncingHubSpot] = useState(false);
  const [importDataset, setImportDataset] = useState<OpsImportDatasetType>("clients");
  const [csvDraft, setCsvDraft] = useState<string>(SAMPLE_CSV_TEMPLATES.clients);

  // Pricing state
  const [baseFee, setBaseFee] = useState(String(pricingRules.baseFee));
  const [perMileRate, setPerMileRate] = useState(String(pricingRules.perMileRate));
  const [minCharge, setMinCharge] = useState(String(pricingRules.minimumCharge));
  const [driverSplitPct, setDriverSplitPct] = useState(
    String(Math.round((pricingRules.driverCommissionRate ?? 0.7) * 100))
  );

  // Add Driver modal state (progressive disclosure — no giant inline form!)
  const [addDriverModalOpen, setAddDriverModalOpen] = useState(false);
  const [driverName, setDriverName] = useState("");
  const [driverPhone, setDriverPhone] = useState("");
  const [driverVehicle, setDriverVehicle] = useState("");
  const [driverVehicleType, setDriverVehicleType] =
    useState<VehicleClass>("cargo_van");

  // Auto-check live HubSpot status when visiting the Connect tab
  useEffect(() => {
    if (tab !== "connect") return;
    let cancelled = false;
    void fetchHubSpotConnectionStatus(brandConfig.tenantSlug).then((status) => {
      if (!cancelled && status?.connected) {
        setHubspotConnected(true);
        if (status.hubDomain) setHubspotDomain(status.hubDomain);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [tab, brandConfig.tenantSlug]);

  const verticalMeta = VERTICAL_TEMPLATES[brandConfig.vertical];

  const totalRevenue = orders.reduce((s, o) => s + (o.priceTotal || 0), 0);
  const totalDriverPayouts = orders.reduce((s, o) => s + (o.driverPayout || 0), 0);
  const totalPlatformMargin = Math.max(0, totalRevenue - totalDriverPayouts);
  const deliveredOrders = orders.filter((o) => o.status === "Delivered").length;
  const driverShareInt = Math.round((pricingRules.driverCommissionRate ?? 0.7) * 100);
  const ownerMarginInt = 100 - driverShareInt;

  const previewQuote = calculateDeliveryQuote(15, 25, {
    baseFee: Number(baseFee) || 0,
    perMileRate: Number(perMileRate) || 0,
    fuelPct: pricingRules.fuelPct,
    minimumCharge: Number(minCharge) || 0,
    driverCommissionRate: Math.min(0.95, Math.max(0.4, (Number(driverSplitPct) || 70) / 100)),
    currency: "usd",
  });

  async function handleConnectHubSpot() {
    const returnUrl = Linking.createURL("hubspot-connected");
    const oauthUrl = getHubSpotOAuthStartUrl(brandConfig.tenantSlug, returnUrl);
    await Linking.openURL(oauthUrl);
  }

  async function handlePullHubSpotContacts() {
    setSyncingHubSpot(true);
    try {
      const status = await fetchHubSpotConnectionStatus(brandConfig.tenantSlug);
      if (status?.connected) {
        setHubspotConnected(true);
        if (status.hubDomain) setHubspotDomain(status.hubDomain);
      }

      const pulled = await pullHubSpotClientsCsv({
        tenantSlug: brandConfig.tenantSlug,
        privateAppToken: hubspotToken.trim() || undefined,
      });

      if (pulled.ok && pulled.csv) {
        const res = await importOpsDataset("clients", pulled.csv);
        setHubspotConnected(true);
        if (pulled.hubDomain) setHubspotDomain(pulled.hubDomain);
        await updateCrmSettings({
          ...crmSettings,
          mode: "hubspot_deals",
          hubspotConnected: true,
          hubspotHubDomain: pulled.hubDomain || hubspotDomain,
          hubspotPrivateAppToken: hubspotToken.trim(),
          notificationReplyToEmail: replyToEmail.trim(),
          autoSyncOnDelivered: true,
          lastSyncStatus: `Synced ${pulled.contactsCount} contacts`,
        });
        Alert.alert(
          "HubSpot Synced",
          `${res.message} (${pulled.contactsCount} contacts, ${pulled.companiesCount} companies).`
        );
      } else {
        Alert.alert(
          "Connect HubSpot First",
          pulled.error || 'Tap "Connect HubSpot", approve access, then tap Pull Contacts.'
        );
      }
    } finally {
      setSyncingHubSpot(false);
    }
  }

  async function handleSaveEmailSetting() {
    await updateCrmSettings({
      ...crmSettings,
      mode: "hubspot_deals",
      hubspotConnected,
      hubspotHubDomain: hubspotDomain,
      hubspotPrivateAppToken: hubspotToken.trim(),
      notificationReplyToEmail: replyToEmail.trim(),
    });
    Alert.alert("Saved", "Customer replies and delivery updates will route to this email.");
  }

  async function handleSavePricing() {
    const nextBase = Math.max(0, Number(baseFee) || 0);
    const nextMile = Math.max(0, Number(perMileRate) || 0);
    const nextMin = Math.max(0, Number(minCharge) || 0);
    const nextSplit = Math.min(0.95, Math.max(0.4, (Number(driverSplitPct) || 70) / 100));

    await updatePricingRules({
      baseFee: nextBase,
      perMileRate: nextMile,
      fuelPct: pricingRules.fuelPct,
      minimumCharge: nextMin,
      driverCommissionRate: nextSplit,
      hipaaComplianceMode: pricingRules.hipaaComplianceMode,
      currency: "usd",
    });

    Alert.alert(
      "Rates Saved",
      `New bookings now calculate at $${nextBase.toFixed(0)} base + $${nextMile.toFixed(2)}/mi.`
    );
  }

  function handleAddDriver() {
    if (!driverName.trim() || !driverPhone.trim() || !driverVehicle.trim()) {
      Alert.alert("Missing Info", "Enter driver name, mobile number, and vehicle.");
      return;
    }
    addFleetDriver(
      driverName.trim(),
      driverPhone.trim(),
      driverVehicle.trim(),
      driverVehicleType
    );
    setDriverName("");
    setDriverPhone("");
    setDriverVehicle("");
    setAddDriverModalOpen(false);
    Alert.alert("Driver Added", "Added to your active dispatch roster.");
  }

  return (
    <SafeAreaView className="flex-1 bg-white" edges={["top"]}>
      <BrandHeader
        title="Business Hub"
        subtitle={`${brandConfig.companyName} · ${verticalMeta.shortBadge}`}
      >
        <View className="bg-[#F4F4F5] p-1 rounded-2xl flex-row">
          {(
            [
              { id: "overview", label: "Overview" },
              { id: "connect", label: "Connect" },
              { id: "rates", label: "Rates" },
            ] as { id: AdminTab; label: string }[]
          ).map((t) => {
            const active = tab === t.id;
            return (
              <Pressable
                key={t.id}
                onPress={() => setTab(t.id)}
                style={
                  active
                    ? {
                        backgroundColor: "#FFFFFF",
                        shadowColor: "#09090B",
                        shadowOffset: { width: 0, height: 1 },
                        shadowOpacity: 0.06,
                        shadowRadius: 3,
                      }
                    : undefined
                }
                className="flex-1 py-2 rounded-xl items-center"
              >
                <Text
                  className={`text-xs font-bold ${
                    active ? "text-[#09090B]" : "text-[#71717A]"
                  }`}
                >
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </BrandHeader>

      <ScrollView
        className="flex-1 bg-white"
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
      >
        {/* TAB 1: OVERVIEW (Net Profit Hero + Compact Fleet List) */}
        {tab === "overview" ? (
          <View>
            <View className="pt-5 pb-5">
              <View className="flex-row items-center justify-between">
                <Text className="text-xs font-bold text-[#71717A] uppercase tracking-wider">
                  Net Profit
                </Text>
                <View
                  style={{ backgroundColor: brandConfig.theme.primarySoft }}
                  className="px-2.5 py-1 rounded-full"
                >
                  <Text
                    style={{
                      color: brandConfig.theme.primary,
                      fontVariant: ["tabular-nums"],
                    }}
                    className="text-[11px] font-bold"
                  >
                    {ownerMarginInt}% Margin
                  </Text>
                </View>
              </View>

              <Text
                style={{ fontVariant: ["tabular-nums"] }}
                className="text-[38px] font-bold text-[#09090B] tracking-tight mt-1"
              >
                ${totalPlatformMargin.toFixed(2)}
              </Text>

              <View className="mt-4 pt-4 border-t border-[#F4F4F5] gap-3">
                <View className="flex-row items-center justify-between">
                  <Text className="text-[15px] font-medium text-[#09090B]">
                    Gross volume ({orders.length} runs)
                  </Text>
                  <Text
                    style={{ fontVariant: ["tabular-nums"] }}
                    className="text-[15px] font-bold text-[#09090B]"
                  >
                    ${totalRevenue.toFixed(2)}
                  </Text>
                </View>

                <View className="flex-row items-center justify-between">
                  <Text className="text-[14px] text-[#71717A]">
                    Driver payouts ({driverShareInt}%)
                  </Text>
                  <Text
                    style={{ fontVariant: ["tabular-nums"] }}
                    className="text-[14px] font-semibold text-[#71717A]"
                  >
                    -${totalDriverPayouts.toFixed(2)}
                  </Text>
                </View>

                <View className="flex-row items-center justify-between">
                  <Text className="text-[14px] text-[#71717A]">
                    Completed with POD
                  </Text>
                  <Text
                    style={{ fontVariant: ["tabular-nums"] }}
                    className="text-[14px] font-bold text-[#09090B]"
                  >
                    {deliveredOrders} of {orders.length}
                  </Text>
                </View>
              </View>
            </View>

            <View className="h-[1px] bg-[#F4F4F5]" />

            {/* Clean Fleet Roster */}
            <View className="pt-5">
              <View className="flex-row items-center justify-between mb-3">
                <Text className="text-xs font-bold uppercase tracking-wider text-[#71717A]">
                  Fleet Drivers ({drivers.length})
                </Text>
                <Pressable
                  onPress={() => setAddDriverModalOpen(true)}
                  className="bg-[#F4F4F5] px-3 py-1.5 rounded-full flex-row items-center gap-1"
                >
                  <Ionicons name="add" size={14} color="#09090B" />
                  <Text className="text-xs font-bold text-[#09090B]">
                    Add Driver
                  </Text>
                </Pressable>
              </View>

              {drivers.map((drv, idx) => (
                <View key={drv.id}>
                  {idx > 0 ? (
                    <View className="ml-[48px] h-[1px] bg-[#F4F4F5]" />
                  ) : null}
                  <View className="py-3 flex-row items-center justify-between">
                    <View className="flex-row items-center gap-3 flex-1 pr-2">
                      <View className="w-9 h-9 rounded-full bg-[#F4F4F5] items-center justify-center">
                        <Ionicons
                          name="car-sport-outline"
                          size={17}
                          color="#09090B"
                        />
                      </View>
                      <View className="flex-1">
                        <Text className="text-[15px] font-semibold text-[#09090B]">
                          {drv.name}
                        </Text>
                        <Text
                          numberOfLines={1}
                          className="text-xs text-[#71717A]"
                        >
                          {drv.vehicleDetails}
                        </Text>
                      </View>
                    </View>
                    <Pressable
                      onPress={() => void sendDriverInviteLink(drv.name, drv.phone)}
                      className="bg-[#F4F4F5] px-3 py-1.5 rounded-full"
                    >
                      <Text className="text-xs font-bold text-[#09090B]">
                        Invite SMS
                      </Text>
                    </Pressable>
                  </View>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {/* TAB 2: CONNECT (1-Click HubSpot + Email + Share Links) */}
        {tab === "connect" ? (
          <View className="pt-5 gap-4">
            {/* Hero 1: HubSpot 1-Click OAuth Card */}
            <View className="bg-[#F4F4F5] rounded-2xl p-4 gap-3.5">
              <View className="flex-row items-center justify-between">
                <View className="flex-row items-center gap-3 flex-1 pr-2">
                  <View className="w-10 h-10 rounded-2xl bg-[#09090B] items-center justify-center">
                    <Ionicons
                      name="git-network-outline"
                      size={19}
                      color="#FFFFFF"
                    />
                  </View>
                  <View className="flex-1">
                    <Text className="text-[15px] font-bold text-[#09090B]">
                      HubSpot CRM
                    </Text>
                    <Text className="text-xs text-[#71717A]">
                      {hubspotConnected
                        ? `Connected · ${hubspotDomain || "Live"}`
                        : "1-Click OAuth · Zero API keys"}
                    </Text>
                  </View>
                </View>
                {hubspotConnected ? (
                  <View className="bg-emerald-100 px-2.5 py-1 rounded-full">
                    <Text className="text-[11px] font-bold text-emerald-800">
                      Live
                    </Text>
                  </View>
                ) : null}
              </View>

              <Pressable
                onPress={handleConnectHubSpot}
                style={{ backgroundColor: brandConfig.theme.primary }}
                className="h-12 rounded-xl flex-row items-center justify-center gap-2 active:opacity-85"
              >
                <Ionicons name="link-outline" size={16} color="#FFFFFF" />
                <Text className="text-sm font-bold text-white">
                  {hubspotConnected ? "Reconnect HubSpot" : "Connect HubSpot"}
                </Text>
              </Pressable>

              <Pressable
                onPress={handlePullHubSpotContacts}
                disabled={syncingHubSpot}
                className="h-11 bg-white rounded-xl flex-row items-center justify-center gap-2 active:opacity-85"
              >
                <Ionicons name="sync-outline" size={15} color="#09090B" />
                <Text className="text-xs font-bold text-[#09090B]">
                  {syncingHubSpot
                    ? "Pulling Contacts..."
                    : "Pull Contacts from HubSpot"}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setShowAdvancedHubSpot((v) => !v)}
                className="pt-0.5"
              >
                <Text className="text-[11px] font-semibold text-[#71717A]">
                  {showAdvancedHubSpot
                    ? "▾ Hide Private App Token"
                    : "▸ Advanced: Use Private App Token"}
                </Text>
              </Pressable>

              {showAdvancedHubSpot ? (
                <TextInput
                  value={hubspotToken}
                  onChangeText={setHubspotToken}
                  autoCapitalize="none"
                  placeholder="pat-na1-..."
                  placeholderTextColor="#A1A1AA"
                  className="bg-white rounded-xl px-3.5 py-2.5 text-xs font-medium text-[#09090B]"
                />
              ) : null}
            </View>

            {/* Hero 2: Business Notification Email */}
            <View className="bg-[#F4F4F5] rounded-2xl p-4 gap-2.5">
              <Text className="text-sm font-bold text-[#09090B]">
                Dispatch Email (Customer Replies)
              </Text>
              <Text className="text-xs text-[#71717A]">
                Booking receipts and signed POD emails use this address for replies.
              </Text>
              <View className="flex-row gap-2">
                <TextInput
                  value={replyToEmail}
                  onChangeText={setReplyToEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  placeholder="dispatch@yourcompany.com"
                  placeholderTextColor="#A1A1AA"
                  className="flex-1 bg-white rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#09090B]"
                />
                <Pressable
                  onPress={handleSaveEmailSetting}
                  className="bg-[#09090B] px-4 rounded-xl items-center justify-center"
                >
                  <Text className="text-xs font-bold text-white">Save</Text>
                </Pressable>
              </View>
            </View>

            {/* Hero 3: Share Links (Zero-Download Web Portal + Driver Invite) */}
            <View className="pt-1">
              <Text className="text-xs font-bold uppercase tracking-wider text-[#71717A] mb-2">
                Share With Clients & Drivers
              </Text>

              <Pressable
                onPress={() => void shareCustomerBookingLink()}
                className="py-3.5 flex-row items-center justify-between active:opacity-75"
              >
                <View className="flex-row items-center gap-3 flex-1 pr-2">
                  <View className="w-9 h-9 rounded-xl bg-[#F4F4F5] items-center justify-center">
                    <Ionicons name="globe-outline" size={18} color="#09090B" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-[15px] font-semibold text-[#09090B]">
                      Customer Web Booking Link
                    </Text>
                    <Text numberOfLines={1} className="text-xs text-[#71717A]">
                      No app download required for shippers
                    </Text>
                  </View>
                </View>
                <Ionicons name="share-outline" size={18} color="#09090B" />
              </Pressable>

              <View className="ml-[48px] h-[1px] bg-[#F4F4F5]" />

              <Pressable
                onPress={() =>
                  void sendDriverInviteLink(
                    drivers[0]?.name || "Driver",
                    brandConfig.supportPhone
                  )
                }
                className="py-3.5 flex-row items-center justify-between active:opacity-75"
              >
                <View className="flex-row items-center gap-3 flex-1 pr-2">
                  <View className="w-9 h-9 rounded-xl bg-[#F4F4F5] items-center justify-center">
                    <Ionicons name="person-add-outline" size={18} color="#09090B" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-[15px] font-semibold text-[#09090B]">
                      Send Driver App Invite
                    </Text>
                    <Text numberOfLines={1} className="text-xs text-[#71717A]">
                      1-tap SMS sign-in for your fleet
                    </Text>
                  </View>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#A1A1AA" />
              </Pressable>
            </View>

            {/* Progressive Disclosure: CSV / Spreadsheet Tools */}
            <View className="pt-2 border-t border-[#F4F4F5]">
              <Pressable
                onPress={() => setShowCsvDrawer((v) => !v)}
                className="py-2 flex-row items-center justify-between"
              >
                <Text className="text-xs font-bold text-[#71717A]">
                  Spreadsheet Import & CSV Export
                </Text>
                <Ionicons
                  name={showCsvDrawer ? "chevron-up" : "chevron-down"}
                  size={16}
                  color="#71717A"
                />
              </Pressable>

              {showCsvDrawer ? (
                <View className="bg-[#F4F4F5] rounded-2xl p-3.5 mt-2 gap-2.5">
                  <View className="flex-row gap-2">
                    {(["clients", "drivers", "orders"] as OpsImportDatasetType[]).map(
                      (ds) => (
                        <Pressable
                          key={ds}
                          onPress={() => {
                            setImportDataset(ds);
                            setCsvDraft(SAMPLE_CSV_TEMPLATES[ds]);
                          }}
                          className={`flex-1 py-2 rounded-xl items-center ${
                            importDataset === ds ? "bg-[#09090B]" : "bg-white"
                          }`}
                        >
                          <Text
                            className={`text-xs font-bold capitalize ${
                              importDataset === ds
                                ? "text-white"
                                : "text-[#09090B]"
                            }`}
                          >
                            {ds}
                          </Text>
                        </Pressable>
                      )
                    )}
                  </View>

                  <TextInput
                    value={csvDraft}
                    onChangeText={setCsvDraft}
                    multiline
                    numberOfLines={4}
                    textAlignVertical="top"
                    className="bg-white rounded-xl p-3 text-xs text-[#09090B] min-h-[84px]"
                  />

                  <View className="flex-row gap-2">
                    <Pressable
                      onPress={async () => {
                        const res = await importOpsDataset(importDataset, csvDraft);
                        Alert.alert(res.importedCount > 0 ? "Imported" : "Notice", res.message);
                      }}
                      className="flex-1 h-10 bg-[#09090B] rounded-xl items-center justify-center"
                    >
                      <Text className="text-xs font-bold text-white">
                        Import CSV
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => void exportLedgerCsv()}
                      className="flex-1 h-10 bg-white rounded-xl items-center justify-center"
                    >
                      <Text className="text-xs font-bold text-[#09090B]">
                        Export Ledger
                      </Text>
                    </Pressable>
                  </View>
                </View>
              ) : null}
            </View>
          </View>
        ) : null}

        {/* TAB 3: RATES (Clean Calculator + Save) */}
        {tab === "rates" ? (
          <View className="pt-5 gap-4">
            <View className="bg-[#F4F4F5] rounded-2xl p-4 flex-row items-center justify-between">
              <View>
                <Text className="text-xs font-bold uppercase tracking-wider text-[#71717A]">
                  15-Mile Sample Quote
                </Text>
                <Text className="text-xs text-[#71717A] mt-0.5">
                  Driver gets ${previewQuote.driverPayout.toFixed(2)} · You keep $
                  {previewQuote.platformMargin.toFixed(2)}
                </Text>
              </View>
              <Text
                style={{ fontVariant: ["tabular-nums"] }}
                className="text-[26px] font-bold text-[#09090B]"
              >
                ${previewQuote.total.toFixed(0)}
              </Text>
            </View>

            <View className="flex-row gap-3">
              <View className="flex-1">
                <Text className="text-xs font-semibold text-[#71717A] mb-1.5">
                  Base Fee ($)
                </Text>
                <TextInput
                  value={baseFee}
                  onChangeText={setBaseFee}
                  keyboardType="decimal-pad"
                  className="bg-[#F4F4F5] rounded-xl px-4 py-3 text-[15px] font-bold text-[#09090B]"
                />
              </View>
              <View className="flex-1">
                <Text className="text-xs font-semibold text-[#71717A] mb-1.5">
                  Per Mile ($)
                </Text>
                <TextInput
                  value={perMileRate}
                  onChangeText={setPerMileRate}
                  keyboardType="decimal-pad"
                  className="bg-[#F4F4F5] rounded-xl px-4 py-3 text-[15px] font-bold text-[#09090B]"
                />
              </View>
            </View>

            <View className="flex-row gap-3">
              <View className="flex-1">
                <Text className="text-xs font-semibold text-[#71717A] mb-1.5">
                  Minimum ($)
                </Text>
                <TextInput
                  value={minCharge}
                  onChangeText={setMinCharge}
                  keyboardType="decimal-pad"
                  className="bg-[#F4F4F5] rounded-xl px-4 py-3 text-[15px] font-bold text-[#09090B]"
                />
              </View>
              <View className="flex-1">
                <Text className="text-xs font-semibold text-[#71717A] mb-1.5">
                  Driver Split (%)
                </Text>
                <TextInput
                  value={driverSplitPct}
                  onChangeText={setDriverSplitPct}
                  keyboardType="number-pad"
                  className="bg-[#F4F4F5] rounded-xl px-4 py-3 text-[15px] font-bold text-[#09090B]"
                />
              </View>
            </View>

            <Pressable
              onPress={handleSavePricing}
              style={{ backgroundColor: brandConfig.theme.primary }}
              className="h-[54px] rounded-2xl items-center justify-center mt-2 active:opacity-90"
            >
              <Text className="text-white font-bold text-[15px]">
                Save Rate Card
              </Text>
            </Pressable>
          </View>
        ) : null}
      </ScrollView>

      {/* Clean Add Driver Bottom Sheet */}
      <Modal
        visible={addDriverModalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setAddDriverModalOpen(false)}
      >
        <View className="flex-1 bg-black/50 justify-end">
          <View className="bg-white rounded-t-[32px] pt-3 pb-8 px-6 gap-3">
            <View className="items-center mb-1">
              <View className="w-9 h-1 rounded-full bg-[#E4E4E7]" />
            </View>
            <View className="flex-row items-center justify-between">
              <Text className="text-lg font-bold text-[#09090B]">
                Add Fleet Driver
              </Text>
              <Pressable
                onPress={() => setAddDriverModalOpen(false)}
                className="w-8 h-8 rounded-full bg-[#F4F4F5] items-center justify-center"
              >
                <Ionicons name="close" size={18} color="#09090B" />
              </Pressable>
            </View>

            <TextInput
              value={driverName}
              onChangeText={setDriverName}
              placeholder="Full Name (e.g. Jordan Brooks)"
              placeholderTextColor="#A1A1AA"
              className="bg-[#F4F4F5] rounded-xl px-4 py-3 text-sm text-[#09090B]"
            />
            <TextInput
              value={driverPhone}
              onChangeText={setDriverPhone}
              keyboardType="phone-pad"
              placeholder="Mobile Phone (for SMS Login)"
              placeholderTextColor="#A1A1AA"
              className="bg-[#F4F4F5] rounded-xl px-4 py-3 text-sm text-[#09090B]"
            />
            <TextInput
              value={driverVehicle}
              onChangeText={setDriverVehicle}
              placeholder="Vehicle (e.g. 2024 Ford Transit 250)"
              placeholderTextColor="#A1A1AA"
              className="bg-[#F4F4F5] rounded-xl px-4 py-3 text-sm text-[#09090B]"
            />

            <View className="flex-row gap-2">
              {(["sedan", "suv", "cargo_van"] as VehicleClass[]).map((v) => (
                <Pressable
                  key={v}
                  onPress={() => setDriverVehicleType(v)}
                  className={`flex-1 py-2.5 rounded-xl items-center ${
                    driverVehicleType === v ? "bg-[#09090B]" : "bg-[#F4F4F5]"
                  }`}
                >
                  <Text
                    className={`text-xs font-bold ${
                      driverVehicleType === v ? "text-white" : "text-[#09090B]"
                    }`}
                  >
                    {v === "cargo_van" ? "Cargo Van" : v.toUpperCase()}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Pressable
              onPress={handleAddDriver}
              style={{ backgroundColor: brandConfig.theme.primary }}
              className="h-[52px] rounded-2xl items-center justify-center mt-1"
            >
              <Text className="text-white font-bold text-sm">
                Add to Fleet
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
