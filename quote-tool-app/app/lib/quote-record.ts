import type { QuoteIntegrationState } from "@/app/lib/crm";
import type { RapidQuoteCompanyKey, RapidQuoteOutputTemplateKey } from "@/app/lib/branding-types";

export type CurrencyCode = "USD" | "CAD" | "EUR" | string;
export type QuoteStatus = "draft" | "in_review" | "approved" | "sent" | "booked";
export type SectionAMode = "pool" | "per_kit";
export type QuoteType = "purchase" | "lease";
export type LeaseTermMonths = 3 | 6 | 9 | 12 | 24 | 36;
export type QuoteWorkflowMode = "quick_quote" | "major_project";
export type QuotePriceStatus = "confirmed" | "allowance" | "tbd" | "included";

export type QuoteLineBilling = {
  cadence: "one_time" | "monthly" | "annual";
  startsYear?: 1 | 2;
  unitLabel?: string;
};

export type QuoteStructuredTextBlockType = "heading" | "paragraph" | "bullet_list" | "numbered_list";

export type QuoteStructuredTextBlock = {
  id: string;
  type: QuoteStructuredTextBlockType;
  text?: string;
  items?: string[];
};

export type QuoteTextBlock = {
  enabled: boolean;
  heading?: string;
  customerContext?: string;
  body?: string;
  paragraphs: string[];
  blocks?: QuoteStructuredTextBlock[];
};

export type QuoteCustomFieldVisibility = "customer" | "internal";

export type QuoteCustomField = {
  id: string;
  label: string;
  value: string;
  visibility: QuoteCustomFieldVisibility;
};

export type AddressBlock = {
  companyName?: string;
  attention?: string;
  lines: string[];
};

export type QuoteParty = {
  name: string;
  logoText?: string;
  logoDataUrl?: string;
  contactName: string;
  contactPhone: string;
  contactEmail: string;
  addressLines: string[];
};

export type QuoteRevision = {
  version: string;
  changeDetails: string;
  recordedAt?: string;
  revisionId?: string;
};

export type QuoteGovernanceState = {
  schemaVersion: number;
  quoteFamilyId: string;
  revisionId: string;
  revisionNumber: number;
  revisionLabel: string;
  sourceMode: "standalone_first" | "crm_attached";
  sourceOfTruth: "rapidquote";
  accountKey?: string;
  opportunityKey?: string;
  basedOnRevisionId?: string;
};

export type QuoteSectionState = {
  enabled: boolean;
  allowLineAdd: boolean;
  allowLineRemove: boolean;
  allowReorder: boolean;
  builderLabel: string;
};

export type PoolPricingRow = {
  inetRateKey?: string;
  inetFixedKey?: string;
  priceStatus?: QuotePriceStatus;
  billing?: QuoteLineBilling;
  id: string;
  rowType: "service" | "overage" | "terminal_fee" | "support";
  description: string;
  optional?: boolean;
  quantity?: number | null;
  unitLabel?: string | null;
  unitPrice?: number | null;
  monthlyRate?: number | null;
  totalMonthlyRate?: number | null;
  includedText?: string[];
  specSheetLabel?: string;
  sourceLabel?: string;
};

export type PerKitPricingRow = {
  inetRateKey?: string;
  inetFixedKey?: string;
  priceStatus?: QuotePriceStatus;
  billing?: QuoteLineBilling;
  id: string;
  rowType: "service" | "terminal_fee" | "support";
  description: string;
  optional?: boolean;
  quantity?: number | null;
  unitLabel?: string | null;
  unitPrice?: number | null;
  monthlyRate?: number | null;
  totalMonthlyRate?: number | null;
  includedText?: string[];
  specSheetLabel?: string;
  sourceLabel?: string;
};

export type EquipmentPricingRow = {
  inetFixedKey?: string;
  priceStatus?: QuotePriceStatus;
  billing?: QuoteLineBilling;
  id: string;
  sourceType: "standard" | "custom";
  itemName: string;
  optional?: boolean;
  imageUrl?: string;
  itemCategory?: string;
  terminalType?: string;
  partNumber?: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  description?: string;
  specSheetLabel?: string;
  sourceLabel?: string;
};

export type ServicePricingRow = {
  inetFixedKey?: string;
  priceStatus?: QuotePriceStatus;
  lineType?: MajorProjectLineType;
  billing?: QuoteLineBilling;
  id: string;
  sourceType: "standard" | "custom";
  description: string;
  optional?: boolean;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  unitLabel?: string;
  notes?: string;
  specSheetLabel?: string;
  sourceLabel?: string;
  pricingStage?: "budgetary" | "final";
  serviceCategory?: "site_inspection" | "installation" | "custom";
  serviceAgreementCategoryKey?: ServiceAgreementCategoryKey;
  serviceAgreementRateBasis?: ServiceAgreementRateBasis;
  mileageRate?: number | null;
};

export type ServiceAgreementCategoryKey =
  | "rig_up_new_install"
  | "rig_moves"
  | "rig_decommission"
  | "static_site_new_install"
  | "static_site_cancel_terminate"
  | "add_change_remove"
  | "break_fixes_customer_fault"
  | "site_survey";

export type ServiceAgreementRateBasis = "standard" | "non_standard" | "na";

export type MajorProjectSpecAttachment = {
  storageKey: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  updatedAt: string;
};

export type ServiceAgreementAttachment = {
  fileName: string;
  fileUrl?: string;
  note?: string;
};

export type ServiceAgreementCategoryPricing = {
  key: ServiceAgreementCategoryKey;
  label: string;
  rateBasis: ServiceAgreementRateBasis;
  laborRate: number | null;
  mileageRate: number | null;
  notes?: string;
};

export type ServiceAgreementProfile = {
  agreementLabel: string;
  sourceDocument?: ServiceAgreementAttachment;
  signedDate?: string;
  acceptedDate?: string;
  notes?: string;
  categories: ServiceAgreementCategoryPricing[];
  updatedAt?: string;
};

export type QuoteServiceAgreementState = {
  useCustomerDefaults: boolean;
  sourceCustomerProfileId?: string;
  sourceCustomerProfileName?: string;
  lastAppliedAt?: string;
  profile: ServiceAgreementProfile;
};

export type QuoteMetadata = {
  proposalNumber: string;
  proposalDate: string;
  expirationDate?: string;
  revisionVersion: string;
  documentTitle: string;
  documentSubtitle: string;
  companyKey?: RapidQuoteCompanyKey;
  outputTemplateKey?: RapidQuoteOutputTemplateKey;
  customerShortName: string;
  customerProvider: "Starlink" | "UniSIM" | "T-Mobile";
  currencyCode: CurrencyCode;
  salesTaxAmount?: number;
  status: QuoteStatus;
  quoteType: QuoteType;
  workflowMode?: QuoteWorkflowMode;
  leaseTermMonths?: LeaseTermMonths;
  leaseMarginPercent?: number;
  hasActiveDataAgreement?: boolean;
  ownerUserId?: string;
  ownerName?: string;
  accountId?: string;
  accountName?: string;
  opportunityId?: string;
  opportunityName?: string;
  lastTouchedAt?: string;
};

export type QuoteInternalMeta = {
  playbook?: { reviewOnly?: boolean; code: string; active: number; deployments: number; approval: boolean; rateVersion: string };
  quoteId: string;
  quoteStatus: QuoteStatus;
  internalNotes?: string;
  crmOwnerLabel?: string;
  crmSyncReady?: boolean;
  savedProposalId?: string;
  savedCustomerProfileId?: string;
  workspaceOwnerId?: string;
  workspaceOwnerName?: string;
};

export type QuoteCommercialCostInputs = {
  annualSubscriptionCost?: number;
  oneTimeEquipmentCost: number;
  oneTimeLaborCost: number;
  oneTimeOtherCost: number;
  recurringVendorCost: number;
  recurringSupportCost: number;
  recurringOtherCost: number;
};

export type QuoteCommercialMeta = {
  optionLabel: string;
  comparisonGroup?: string;
  notes?: string;
};

export type QuoteCommercialState = {
  internalOnly: true;
  phase: "margin-foundation";
  meta: QuoteCommercialMeta;
  costs: QuoteCommercialCostInputs;
};

export type QuoteDocumentationDetails = {
  proposalTitle: string;
  proposalDateLabel: string;
  proposalNumberLabel: string;
  customerAddressHeading: string;
  inetAddressHeading: string;
  preparedByLabel?: string;
  inetSalesHeading?: string;
  billToHeading?: string;
  shipToHeading?: string;
};

export type QuoteApprovalDetails = {
  heading: string;
  signatureLabel: string;
  customerNameLabel: string;
  dateLabel: string;
  approvalNote?: string;
};

export type QuoteWarrantyDetails = {
  enabled: boolean;
  heading: string;
  manufacturerReference: string;
  coverageNote: string;
  claimNote?: string;
};

export type QuoteTermsPackageKey =
  | "starlink_only"
  | "integration_only"
  | "starlink_plus_integration";

export type QuoteTermsSection = {
  selectedPackageKey?: QuoteTermsPackageKey;
  generalStarlinkServiceTermsTitle: string;
  generalStarlinkServiceTerms: string[];
  pricingTermsTitle: string;
  pricingTerms: string[];
};

export type QuoteSectionA = QuoteSectionState & {
  mode: SectionAMode;
  // The two sets of line items already live in poolRows and perKitRows.
  // Save only the inactive plan's accompanying customer copy and usage settings.
  inactivePlan?: {
    mode: SectionAMode;
    title: string;
    introText?: string;
    explanatoryParagraphs?: string[];
    dataPlanDetails: string;
    overageOptIn: QuoteOrderProcessing["overageOptIn"];
    overage: ProcessingRate;
    pricingClauses: Array<{ index: number; text: string }>;
  };
  title: string;
  introText?: string;
  explanatoryParagraphs?: string[];
  termMonths: number;
  poolRows: PoolPricingRow[];
  perKitRows: PerKitPricingRow[];
  computed: {
    terminalAccessFeeDefault: number;
    block50Default: number;
    block500Default: number;
    monthlyRecurringTotal: number;
  };
};

export type QuoteSectionB = QuoteSectionState & {
  title: string;
  introText?: string;
  lineItems: EquipmentPricingRow[];
  computed: {
    equipmentTotal: number;
  };
};

export type QuoteSectionC = QuoteSectionState & {
  title: string;
  introText?: string;
  lineItems: ServicePricingRow[];
  computed: {
    serviceTotal: number;
  };
};

export type QuoteDocumentRules = {
  preserveTemplateLook: true;
  keepRowsTogether: true;
  keepSectionHeadingWithContent: true;
  preventRowSplitAcrossPages: true;
  avoidOrphanedSectionHeaders: true;
};

export type MajorProjectLineType =
  | "hardware"
  | "software"
  | "subscription"
  | "installation"
  | "service"
  | "support"
  | "managed_service"
  | "optional_service"
  | "internal_labor"
  | "shipping"
  | "tax"
  | "other";

export type MajorProjectRevenueSchedule = "one_time" | "recurring";
export type MajorProjectCostBasis = "vendor_quote" | "msrp" | "estimate" | "internal_labor" | "blended" | "other";
export type MajorProjectResaleBasis = "fixed_fee" | "cost_plus" | "target_margin" | "pass_through" | "bundle" | "other";

export type LaborTask = { id: string; task: string; role: string; people: number; hours: number; hourlyCost: number };

export type MajorProjectComponent = {
  priceLocked?: boolean;
  priceStatus?: QuotePriceStatus;
  customerLabelOverride?: boolean;
  laborTasks?: LaborTask[];
  quickQuoteSource?: { section: "sectionA" | "sectionB" | "sectionC"; rowId: string; usageBased?: boolean };
  billing?: QuoteLineBilling;
  id: string;
  internalName: string;
  customerFacingLabel?: string;
  optional?: boolean;
  imageUrl?: string;
  specSheetLabel?: string;
  specSheetLocation?: string;
  specSheetAttachment?: MajorProjectSpecAttachment;
  vendor: string;
  manufacturer?: string;
  category: string;
  lineType: MajorProjectLineType;
  quantity: number;
  unit: string;
  customerUnitPrice: number;
  customerExtendedPrice: number;
  vendorUnitCost: number;
  vendorExtendedCost: number;
  schedule: MajorProjectRevenueSchedule;
  costBasis: MajorProjectCostBasis;
  resaleBasis: MajorProjectResaleBasis;
  laborBucket?: string;
  serviceBucket?: string;
  passThrough: boolean;
  bundleAssignmentId?: string;
  notes?: string;
  importSource?: MajorProjectSimpleRowImportSource;
};

export type MajorProjectBundle = {
  priceStatus?: QuotePriceStatus;
  customerLabelOverride?: boolean;
  billing?: QuoteLineBilling;
  id: string;
  internalName: string;
  customerFacingLabel: string;
  optional?: boolean;
  description?: string;
  specSheetLabel?: string;
  specSheetLocation?: string;
  specSheetAttachment?: MajorProjectSpecAttachment;
  componentIds: string[];
  includedCostComponentIds?: string[];
  includedRevenueComponentIds?: string[];
  schedule?: MajorProjectRevenueSchedule | "mixed";
  category?: string;
};

export type MajorProjectCustomerQuoteLine = {
  priceStatus?: QuotePriceStatus;
  billing?: QuoteLineBilling;
  id: string;
  lineItemNumber?: number;
  label: string;
  optional?: boolean;
  description?: string;
  specSheetLabel?: string;
  specSheetLocation?: string;
  specSheetAttachment?: MajorProjectSpecAttachment;
  bundleIds: string[];
  includedCostComponentIds?: string[];
  includedRevenueComponentIds?: string[];
  schedule?: MajorProjectRevenueSchedule | "mixed";
  presentationCategory?: "recurring" | "hardware" | "services" | "other";
};

export type MajorProjectVendorSummary = {
  annualRevenue?: number;
  annualCost?: number;
  vendor: string;
  manufacturer?: string;
  oneTimeRevenue: number;
  recurringRevenue: number;
  oneTimeCost: number;
  recurringCost: number;
};

export type MajorProjectSimpleBucket = "mrr" | "hardware" | "install" | "other_vendor" | "support_recurring" | "other_recurring";
export type MajorProjectBuilderMode = "simple" | "advanced";

export type MajorProjectSimpleRowImportSource = {
  type: "vendor_quote";
  importId: string;
  fileName: string;
  vendorName?: string;
  rowNumber?: number;
};

export type MajorProjectSimpleRow = {
  priceLocked?: boolean;
  priceStatus?: QuotePriceStatus;
  billing?: QuoteLineBilling;
  id: string;
  label: string;
  optional?: boolean;
  imageUrl?: string;
  description?: string;
  specSheetLabel?: string;
  specSheetLocation?: string;
  specSheetAttachment?: MajorProjectSpecAttachment;
  quantity: number;
  unit?: string;
  customerUnitPrice: number;
  customerExtendedPrice: number;
  ourUnitCost: number;
  ourExtendedCost: number;
  bucket: MajorProjectSimpleBucket;
  importSource?: MajorProjectSimpleRowImportSource;
};

export type MajorProjectVendorQuoteDraftItem = {
  id: string;
  label: string;
  description?: string;
  quantity: number;
  unit?: string;
  unitPrice: number;
  extendedPrice: number;
  unitCost?: number;
  extendedCost?: number;
  bucket: MajorProjectSimpleBucket;
  rowNumber?: number;
  vendor?: string;
  itemCode?: string;
  manufacturer?: string;
  warranty?: string;
  origin?: string;
  quoteReference?: string;
  rowKind?: "item" | "charge";
  reviewState?: "ready" | "needs_review";
};

export type MajorProjectVendorQuoteSource = "drop" | "picker";

export type MajorProjectVendorQuoteImport = {
  id: string;
  fileName: string;
  sizeBytes: number;
  mimeType?: string;
  capturedAt: string;
  source: MajorProjectVendorQuoteSource;
  status: "reading" | "loaded" | "error";
  vendorName?: string;
  quoteLabel?: string;
  pricingMarginPercent?: number;
  readError?: string;
  extractionMode?: "deterministic" | "ai_fallback" | "placeholder";
  previewItems?: MajorProjectVendorQuoteDraftItem[];
  importedRowIds?: string[];
  importedComponentIds?: string[];
  importedAt?: string;
};

export type MajorProjectOption = {
  quickQuoteSource?: {
    sections: QuoteRecord["sections"];
    commercialMeta: QuoteCommercialMeta;
  };
  id: string;
  label: string;
  description?: string;
  siteCount: number;
  monthlyRatePerSite: number;
  hardwarePerSite: number;
  installPerSite: number;
  otherOneTimePerSite: number;
  vendorRecurringPerSite: number;
  supportRecurringPerSite: number;
  otherRecurringPerSite: number;
  simpleRows?: MajorProjectSimpleRow[];
  vendorQuotes?: MajorProjectVendorQuoteImport[];
  components?: MajorProjectComponent[];
  bundles?: MajorProjectBundle[];
  customerQuoteLines?: MajorProjectCustomerQuoteLine[];
  vendorSummary?: MajorProjectVendorSummary[];
};

export type MajorProjectSummary = {
  projectName: string;
  projectDescription: string;
  versionLabel: string;
  paymentTerms: string;
  billingStart: string;
  assumptions: string;
  systemDrawings?: MajorProjectSpecAttachment[];
};

export type MajorProjectBomImportSheetRow = {
  rowNumber: number;
  cells: string[];
};

export type MajorProjectBomImportSheet = {
  name: string;
  rowCount: number;
  rows: MajorProjectBomImportSheetRow[];
};

export type MajorProjectBomColumnKey =
  | "name"
  | "description"
  | "quantity"
  | "vendor"
  | "manufacturer"
  | "unitCost"
  | "totalCost";

export type MajorProjectBomColumnMap = Partial<Record<MajorProjectBomColumnKey, number | null>>;

export type MajorProjectBomImportState = {
  fileName: string;
  sizeBytes: number;
  mimeType?: string;
  capturedAt: string;
  source: "drop" | "picker";
  status: "captured" | "reading" | "loaded" | "error";
  reviewState: "pending" | "pre_import_review";
  sheetNames?: string[];
  sheets?: MajorProjectBomImportSheet[];
  aiExtractedSheetNames?: string[];
  selectedSheetName?: string;
  reviewedColumnMapBySheet?: Partial<Record<string, MajorProjectBomColumnMap>>;
  readError?: string;
  importedComponentCount?: number;
  importedAt?: string;
};

export type MajorProjectCommercialInputs = {
  termMonths: number;
  serviceMix: "managed-network" | "starlink-pool" | "starlink-per-site" | "hybrid";
  siteCount: number;
  activeSites: number;
  monthlyRatePerSite: number;
  oneTimeHardwarePerSite: number;
  oneTimeInstallPerSite: number;
  oneTimeOtherPerSite: number;
  recurringVendorPerSite: number;
  recurringSupportPerSite: number;
  recurringOtherPerSite: number;
  includeHardware: boolean;
  includeInstallation: boolean;
  includeOptionalServices: boolean;
  installationLabel: string;
  equipmentLabel: string;
  recurringLabel: string;
  optionalServicesLabel: string;
  optionalServicesAmount: number;
  overageRatePerGb: number;
  terminalFeePerSite: number;
};

export type MajorProjectState = {
  enabled: boolean;
  builderMode?: MajorProjectBuilderMode;
  summary: MajorProjectSummary;
  bomImport?: MajorProjectBomImportState;
  commercial: MajorProjectCommercialInputs;
  options: MajorProjectOption[];
  activeOptionId: string;
};

export type ProcessingRate = {
  status: "pending" | "priced" | "included" | "not_applicable";
  amount: number | null;
  basis: string;
};
export type ProcessingRateKey = "managementSupport" | "terminalAccess" | "data50" | "data500" | "overages" | "poolTac";
export type ProcessingRequirements = {
  starlinkService: "fixed" | "mini_vehicle";
  pricingStructure: "pending" | "individual" | "pool";
  publicIp: "pending" | "yes" | "no";
  equipmentRequired: "pending" | "yes" | "no";
  subAccountStatus: "pending" | "yes" | "no";
  subAccount: string;
  corporatePricing: "pending" | "yes" | "no";
  corporatePricingReference: string;
  equipment: Record<string, { kind: "pending" | "assembly" | "standalone"; assemblyDetails: string }>;
  rates: Record<ProcessingRateKey, ProcessingRate>;
};

export type QuoteOrderProcessing = {
  requirements?: ProcessingRequirements;
  terminals: string[];
  terminalsStatus: "pending" | "listed" | "not_applicable";
  shippingRequired: "pending" | "yes" | "no";
  shippingContactPhone: string;
  overageOptIn: "pending" | "yes" | "no" | "not_applicable";
  dataPlanDetails: string;
  monitoringSupportDetails: string;
  terminalAccessFeeDetails: string;
  miscellaneousChargesNotes: string;
  notes: string;
};

export type QuoteCustomerOutput = {
  paymentTerms?: string;
  shipsActivated?: "yes" | "no";
  commercialConfirmation?: string;
  fieldServiceConfirmation?: string;
  leaseEndTerms: string;
  postLeaseTerms: string;
  deliveryLeadTime: string;
  billingStart: string;
};

export type ProFormaSettings = {
  reference: string;
  issueDate: string;
  customerPo: string;
  billingPeriod: string;
  notes: string;
};

export type QuoteRecord = {
  metadata: QuoteMetadata;
  governance?: QuoteGovernanceState;
  commercial: QuoteCommercialState;
  majorProject: MajorProjectState;
  serviceAgreement: QuoteServiceAgreementState;
  documentation: QuoteDocumentationDetails;
  approval: QuoteApprovalDetails;
  warranty: QuoteWarrantyDetails;
  terms: QuoteTermsSection;
  customer: QuoteParty;
  inet: QuoteParty;
  billTo: AddressBlock;
  shipTo: AddressBlock;
  shippingSameAsBillTo: boolean;
  orderProcessing?: QuoteOrderProcessing;
  customerOutput?: QuoteCustomerOutput;
  proForma?: ProFormaSettings;
  executiveSummary: QuoteTextBlock;
  customFields?: QuoteCustomField[];
  sections: {
    sectionA: QuoteSectionA;
    sectionB: QuoteSectionB;
    sectionC: QuoteSectionC;
  };
  revisionHistory: QuoteRevision[];
  internal: QuoteInternalMeta;
  integrations: QuoteIntegrationState;
  documentRules: QuoteDocumentRules;
};
