/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Comprehensive registry of all Dozee clinical facilities matching user mappings
export interface FacilityDetails {
  id: string;
  name: string;
  city: string;
  state: string;
  timezone: string;
}

// Excluded organization IDs that should be ignored in calibration telemetry queries
export const EXCLUDED_OCCUPANCY_ORGS: string[] = [
  "3b90c885-7311-4587-afe7-7a9f64de7204",
  "38bbab89-7072-4d08-b475-b68639ee8cda",
];

// Facilities with Occupancy Calibration feature active (Enable = ✅)
export const ENABLED_OCCUPANCY_FACILITIES: FacilityDetails[] = [
  { id: "3d727b66-6353-4b4c-bad5-aca14142d5b9", name: "Monroe manor", city: "Missouri", state: "MO", timezone: "America/Chicago" },
  { id: "4bf5a209-becc-4beb-be69-1c6cf34e2894", name: "Vancrest of Holgate", city: "Ohio", state: "OH", timezone: "America/New_York" },
  { id: "bf5c0fa9-9154-4963-9771-a825a8b07f64", name: "Carillon SNF", city: "Lubbock", state: "TX", timezone: "America/Chicago" },
  { id: "fb5384fe-13e7-4898-b805-449459d27af2", name: "Legacies Nursing and Rehabilitation HOS", city: "Missouri", state: "MO", timezone: "America/Chicago" },
  { id: "03c7615b-057e-4708-be2d-793f226b4c8c", name: "Uvalde Nursing and Rehab", city: "Texas", state: "TX", timezone: "America/Chicago" },
].filter(f => !EXCLUDED_OCCUPANCY_ORGS.includes(f.id));

export const FACILITY_LIST: FacilityDetails[] = [
  { id: "009c05bd-ad44-4710-b578-f7b87a1003e1", name: "Apex Secure Care", city: "Brownfield", state: "TX", timezone: "America/Chicago" },
  { id: "3233842f-1e1c-4621-a2b4-20ccf6b83704", name: "Aspen Meadows Health and Rehab Center", city: "Montana", state: "MT", timezone: "America/Denver" },
  { id: "6542b777-cf8a-4075-ac78-a771b5e6ddb5", name: "Autumn Lake Healthcare", city: "Baltimore", state: "MD", timezone: "America/New_York" },
  { id: "917ab54b-b63c-4d2e-97e6-b66a459b3963", name: "Avante Rehabilitation Center", city: "Texas", state: "TX", timezone: "America/Chicago" },
  { id: "68fe529e-0ade-40c1-ac0e-165c69d23fa0", name: "Bangs Nursing Home", city: "Texas", state: "TX", timezone: "America/Chicago" },
  { id: "b31b1a54-7c58-484f-989d-15d2208acf5e", name: "Brentwood Healthcare Enterprises LLC", city: "Sagamore Hills", state: "OH", timezone: "America/New_York" },
  { id: "f972da23-ea49-40e0-b31e-a860167c3b08", name: "Burbank Parke Care Center", city: "Burbank", state: "OH", timezone: "America/New_York" },
  { id: "6b930cc7-3df3-4efe-86b8-5376685c4e0c", name: "Care Choice", city: "Boerne", state: "TX", timezone: "America/Chicago" },
  { id: "bf5c0fa9-9154-4963-9771-a825a8b07f64", name: "Carillon SNF", city: "Lubbock", state: "TX", timezone: "America/Chicago" },
  { id: "f19f8a05-1c5d-4e14-8fef-7818f06f2e93", name: "Castle Hills", city: "Texas", state: "TX", timezone: "America/Chicago" },
  { id: "afebb14c-5d1b-43d0-b2a9-a13ca3ac43cc", name: "Chelsea Gardens", city: "Missouri City", state: "TX", timezone: "America/Chicago" },
  { id: "11b5499e-2ab9-4f4f-bb99-a3e5e4ad57c0", name: "Church Home Rehabilitation and Healthcare LLC", city: "Missouri", state: "MO", timezone: "America/Chicago" },
  { id: "ee5f55d8-8ef3-4052-9924-64409bea2f47", name: "Cibolo Creek", city: "San Antonio", state: "TX", timezone: "America/Chicago" },
  { id: "8f21f7c7-5313-43f0-b9ed-f1ce95f8067b", name: "Clarendon Nursing Home", city: "Clarendon", state: "TX", timezone: "America/Chicago" },
  { id: "ada96831-bda3-4597-8020-cd95ceecf99e", name: "Country Pointe WSA", city: "Wooster", state: "OH", timezone: "America/New_York" },
  { id: "3c367e12-dc47-4c5c-81d2-adf48d708eb6", name: "Crescent Manor Rehab & Living Centre", city: "Texas", state: "TX", timezone: "America/Chicago" },
  { id: "fbde6837-633b-4835-bfd2-cf163b0c760f", name: "Crystal Care Center of Mansfield", city: "Mansfield", state: "OH", timezone: "America/New_York" },
  { id: "6bd361f3-a729-4a55-aaa6-3bdd852fc922", name: "Denton Village SNF", city: "Denton", state: "TX", timezone: "America/Chicago" },
  { id: "a0d33989-f44f-4424-b10a-28c3c566c6be", name: "DWF Nursing and Rehab", city: "Texas", state: "TX", timezone: "America/Chicago" },
  { id: "c3dbdfde-c00b-45fd-bb38-b3ec3e7e833d", name: "East View Healthcare", city: "Houston", state: "TX", timezone: "America/Chicago" },
  { id: "d76e4d4c-2cef-476d-abad-6d5d0ef554f7", name: "Eagle Lake OPCO LLC SNF", city: "Texas", state: "TX", timezone: "America/Chicago" },
  { id: "7384f8e0-98bc-4f9b-9994-d6b3809dd961", name: "Elsberry Missouri Health Care Center", city: "Elsberry", state: "MO", timezone: "America/Chicago" },
  { id: "bc678104-a98f-495a-a624-0854ed922f0e", name: "Ennis Care Centre", city: "Texas", state: "TX", timezone: "America/Chicago" },
  { id: "73be5f6e-056f-45d0-99b0-f4cebda9bede", name: "Falcon Point Post Acute", city: "Katy", state: "TX", timezone: "America/Chicago" },
  { id: "90409a9f-2ca6-48b2-baad-e69705a3e6c0", name: "Fox Subacute Mechanicsburg", city: "Mechanicsburg", state: "PA", timezone: "America/New_York" },
  { id: "2e41da85-dcae-4688-a6dd-d03f152a0653", name: "Fox Subacute at south Philadelphia LLC", city: "Philadelphia", state: "PA", timezone: "America/New_York" },
  { id: "eb9a3e3c-46ee-40c5-9087-f955cdbe88fe", name: "Fox Subacute South Philadelphia", city: "Philadelphia", state: "PA", timezone: "America/New_York" },
  { id: "d23a7d57-11fd-4ef4-8764-c70bd1067fdc", name: "Friendship Haven Healthcare and Rehabilitation Center", city: "Friendswood", state: "TX", timezone: "America/Chicago" },
  { id: "ea468e9d-9932-4d03-9d9a-235c9fcaf25f", name: "Garden Oaks Health and Rehab", city: "Houston", state: "TX", timezone: "America/Chicago" },
  { id: "0a668492-dd7d-4851-9b01-27a7298d023e", name: "Gardens Nursing and Rehab Center", city: "Florida", state: "FL", timezone: "America/New_York" },
  { id: "5869d8e7-722c-4b00-85d9-ce45ca8d9d8c", name: "Gateway Health", city: "Laredo", state: "TX", timezone: "America/Chicago" },
  { id: "bfa52474-674d-4ec7-94c3-6066e470a5f8", name: "GC - Copperas Cove LTC Partners", city: "Copperas Cove", state: "TX", timezone: "America/Chicago" },
  { id: "136adb76-b9b9-44f4-bd29-a495db672340", name: "GC - Corrigan Care and Rehab Center", city: "Corrigan", state: "TX", timezone: "America/Chicago" },
  { id: "e04a760a-f122-4843-8864-b417ab772824", name: "GC - Creekside Village", city: "Clute", state: "TX", timezone: "America/Chicago" },
  { id: "129e9aa7-8674-4799-854c-f943fb882c23", name: "GC - Groesbeck LTC Nursing and Rehab Center", city: "Groesbeck", state: "TX", timezone: "America/Chicago" },
  { id: "5e9abfd5-62c1-404c-8d38-56c7ac38f23e", name: "GC - Lakeridge Rehab and Nursing", city: "Lubbock", state: "TX", timezone: "America/Chicago" },
  { id: "cb1c528a-d5b8-45bc-8c4c-17f8772d6682", name: "GC - Lubbock LTC Nursing and Rehabilitation", city: "Lubbock", state: "TX", timezone: "America/Chicago" },
  { id: "c02b0db1-ee27-4499-b562-64bdb9d02dac", name: "GC - Mexia LTC Nursing and Rehab", city: "Mexia", state: "TX", timezone: "America/Chicago" },
  { id: "95904eb7-239a-413d-89b6-dad70564b009", name: "GC - Panola County Nursing", city: "Carthage", state: "TX", timezone: "America/Chicago" },
  { id: "7f5df045-ffe9-4b0f-8c14-06ee66ddcdc5", name: "GC - Regency Village LTC", city: "Webster", state: "TX", timezone: "America/Chicago" },
  { id: "5574be35-14de-415f-adc4-f70bf19fd76f", name: "GC - Teague Nursing and Rehab", city: "Teague", state: "TX", timezone: "America/Chicago" },
  { id: "efb7694f-0447-44f7-93f5-55e42feeed2b", name: "GC - Wells LTC Partners", city: "Wells", state: "TX", timezone: "America/Chicago" },
  { id: "126583c6-720c-4d4e-8711-d1442f102146", name: "GC - Woodlake Nursing Center", city: "Clute", state: "TX", timezone: "America/Chicago" },
  { id: "5ec794e9-0db0-44f5-af54-3e7c1bb143f4", name: "GC - Woodland Park Nursing Home", city: "Shepherd", state: "TX", timezone: "America/Chicago" },
  { id: "be5bc991-ada7-4f25-85bf-ed2dee1d8832", name: "Gem City Nursing and Rehab Center", city: "Ohio", state: "OH", timezone: "America/New_York" },
  { id: "fd20c886-ebb4-48ee-93f8-8f154c35a78f", name: "Golden Acres", city: "DFW", state: "TX", timezone: "America/Chicago" },
  { id: "dead33b1-b169-4697-b4bf-0556d10e665c", name: "Grand Terrace", city: "McAllen", state: "TX", timezone: "America/Chicago" },
  { id: "5d53d8c0-fc0e-47fe-80fa-47c600315b5a", name: "Heritage trails nursing and rehab centre", city: "Cleburne", state: "TX", timezone: "America/Chicago" },
  { id: "a5570e02-62a5-45df-8713-b85c775383fd", name: "Hot Springs Health and Rehab Center", city: "Montana", state: "MT", timezone: "America/Denver" },
  { id: "d2144a1e-3739-461f-bcd7-00cf9d8a9994", name: "JAG Columbus", city: "Columbus", state: "OH", timezone: "America/New_York" },
  { id: "d894f45c-794a-4429-9215-0b5cf18f8dff", name: "JAG Healthcare Harding", city: "Marion", state: "OH", timezone: "America/New_York" },
  { id: "191f2016-1ce2-40da-8857-7323db928561", name: "JAG Healthcare Marion", city: "Marion", state: "OH", timezone: "America/New_York" },
  { id: "46aa5582-e3a4-4b5e-98dd-f2d1c7245a91", name: "JAG Mansfield", city: "Mansfield", state: "OH", timezone: "America/New_York" },
  { id: "83fc950d-6cd7-4839-abbd-f99c305e2478", name: "Kaw River Operator LLC", city: "Edwardsville", state: "KS", timezone: "America/Chicago" },
  { id: "1fcaa8ac-8676-48a4-b4c5-1ef3d615da41", name: "Kennedy Health And Rehab", city: "Texas", state: "TX", timezone: "America/Chicago" },
  { id: "e89c7bdd-6edd-4977-930c-5926e42466af", name: "Knox County Nursing Home", city: "Missouri", state: "MO", timezone: "America/Chicago" },
  { id: "3e5d9c4e-ec8d-42b1-b929-3d8e36535be8", name: "La Belle Manor INC", city: "Missouri", state: "MO", timezone: "America/Chicago" },
  { id: "775a3e31-e29e-4daf-8b71-7e46885a2450", name: "Lake Forest Village SNF", city: "Denton", state: "TX", timezone: "America/Chicago" },
  { id: "c4fd5a94-c88f-4b4b-b5d4-d3ce77a9d0be", name: "Lake Haven Nursing and Rehab Center", city: "Florida", state: "FL", timezone: "America/New_York" },
  { id: "de3ef7c3-5554-45be-9dd5-56cf4d6ad328", name: "Lakeshore Village Health Care Center", city: "Texas", state: "TX", timezone: "America/Chicago" },
  { id: "fb5384fe-13e7-4898-b805-449459d27af2", name: "Legacies Nursing and Rehabilitation HOS", city: "Missouri", state: "MO", timezone: "America/Chicago" },
  { id: "255376fc-f060-4592-b878-2f8070bbb619", name: "Lewis County Nursing Home", city: "Texas", state: "TX", timezone: "America/Chicago" },
  { id: "6bee7df0-25b0-45e4-881c-ab37b01686c1", name: "Matrix Dayton Nursing and Rehabilitation", city: "Dayton", state: "TX", timezone: "America/Chicago" },
  { id: "a48c2ccf-ae62-4974-a5b5-588eb1f9406d", name: "Medina Valley Health and Rehabilitation", city: "San Antonio", state: "TX", timezone: "America/Chicago" },
  { id: "2e567429-8933-4ca9-8e8a-5e1d49631b4b", name: "Memorial Medical Nursing Center", city: "Texas", state: "TX", timezone: "America/Chicago" },
  { id: "3d727b66-6353-4b4c-bad5-aca14142d5b9", name: "Monroe manor", city: "Missouri", state: "MO", timezone: "America/Chicago" },
  { id: "fff09630-0963-4ad1-8213-b737476e27b4", name: "Oak Village", city: "Lake Jackson", state: "TX", timezone: "America/Chicago" },
  { id: "743f0314-7bd1-4146-8f6e-64e58af58e7f", name: "Oasis at Pearland", city: "Pearland", state: "TX", timezone: "America/Chicago" },
  { id: "9c831730-7dfb-40a3-9d62-a779525a92a0", name: "Orrville Pointe", city: "Orrville", state: "OH", timezone: "America/New_York" },
  { id: "685576d8-9862-4eac-ac1b-fa24bab88052", name: "Polson Health and Rehab Center", city: "Montana", state: "MT", timezone: "America/Denver" },
  { id: "7918d013-fdf2-495a-9c4e-092c3d398c53", name: "Prairie Acres Nursing Home-SNF", city: "Friona", state: "TX", timezone: "America/Chicago" },
  { id: "8c0e351f-c271-4f55-b8c3-4f2aa0897e49", name: "Quality Living", city: "Webster", state: "TX", timezone: "America/Chicago" },
  { id: "e3518da8-a614-4007-8008-8751831ffd40", name: "Ralls Nursing Home", city: "Ralls", state: "TX", timezone: "America/Chicago" },
  { id: "0bf4d303-abd9-4e92-af2f-e5400d62b79c", name: "Rest Haven - SNF", city: "York", state: "PA", timezone: "America/New_York" },
  { id: "4f252124-1051-4c23-8c0f-0f6657477989", name: "Robert Lee Care Center - SNF", city: "Texas", state: "TX", timezone: "America/Chicago" },
  { id: "37c31378-6246-45bc-8e63-f8bfb1868af7", name: "San Juan Nursing Home", city: "Texas", state: "TX", timezone: "America/Chicago" },
  { id: "87cd759d-0ab6-4730-98c6-f0537e00504a", name: "Sanfield Rehab & Living Centre", city: "Texas", state: "TX", timezone: "America/Chicago" },
  { id: "0b41b1c3-5af3-4d8d-a566-f1604adbfdbd", name: "Shelby Pointe", city: "Shelby", state: "OH", timezone: "America/New_York" },
  { id: "fe5d11a2-e9c3-4006-baaa-0accb2c64f1b", name: "Silver Creek Manor", city: "Bristol", state: "RI", timezone: "America/New_York" },
  { id: "46929dd4-b433-4894-843e-c8f500f9393c", name: "St. Dominic Village", city: "Houston", state: "TX", timezone: "America/Chicago" },
  { id: "625ad086-533f-4b38-b87d-4ee0e90b6033", name: "St. Juanita Residence & Rehabilitation Center", city: "Texas", state: "TX", timezone: "America/Chicago" },
  { id: "d296844a-3915-4e94-9c3b-f8666312ae6e", name: "The Brightpointe", city: "Conroe", state: "TX", timezone: "America/Chicago" },
  { id: "806434a3-37f9-4c69-be13-73c6686a566a", name: "The Medical Resort at Bay Area", city: "Pasadena", state: "TX", timezone: "America/Chicago" },
  { id: "98b4c7aa-cd37-4d33-ae3d-5e575e91368b", name: "The Phoenix Post Acute", city: "Texas", state: "TX", timezone: "America/Chicago" },
  { id: "f4ef1920-d340-4999-a1d3-2000a0e566e4", name: "The Riverside Premier Rehabilitation and Healing Center", city: "New York", state: "NY", timezone: "America/New_York" },
  { id: "a472f178-5b19-4bf9-8e49-f2af220ac77c", name: "The Shoal", city: "Texas", state: "TX", timezone: "America/Chicago" },
  { id: "92795c09-415f-4fee-b99d-20d15583e177", name: "The Village at Rockville", city: "Rockville", state: "MD", timezone: "America/New_York" },
  { id: "9de5512a-a956-446e-8216-e5972d895475", name: "Thrive Rehabilitation of Pearland", city: "Pearland", state: "TX", timezone: "America/Chicago" },
  { id: "abce0fe6-58f9-4234-8e0d-01a3be761a5b", name: "Treemont Health Care Center ALF", city: "Texas", state: "TX", timezone: "America/Chicago" },
  { id: "ac3148c8-d8b9-41c8-9654-b73323f626a2", name: "Treemont health care center SNF", city: "Houston area", state: "TX", timezone: "America/Chicago" },
  { id: "8b7a25bf-3171-4a4d-a80e-a29cdc142cf9", name: "Truman Lake Manor", city: "Lowry City", state: "MO", timezone: "America/Chicago" },
  { id: "4f2be40b-7454-4dd1-a1a9-f2e8486de1f0", name: "TruCare Living Centers Columbus", city: "Columbus", state: "TX", timezone: "America/Chicago" },
  { id: "64f6b20f-a735-4f52-b6dc-c2d88eae3786", name: "Tuscany Village Skilled Nursing & Rehabilitation", city: "Houston", state: "TX", timezone: "America/Chicago" },
  { id: "ebad38db-2fe5-4099-abea-841a47be4086", name: "Union City Care Center", city: "Union City", state: "OH", timezone: "America/New_York" },
  { id: "03c7615b-057e-4708-be2d-793f226b4c8c", name: "Uvalde Nursing and Rehab", city: "Texas", state: "TX", timezone: "America/Chicago" },
  { id: "fa17623d-d206-4734-a87d-2bfebccaf134", name: "Vancrest of Delphos - SNF", city: "Delphos", state: "OH", timezone: "America/New_York" },
  { id: "4134ab21-c93a-4605-81df-5e1dc8c8bb7c", name: "Vancrest of Hicksville", city: "Ohio", state: "OH", timezone: "America/New_York" },
  { id: "4bf5a209-becc-4beb-be69-1c6cf34e2894", name: "Vancrest of Holgate", city: "Ohio", state: "OH", timezone: "America/New_York" },
  { id: "5d5bccac-c817-42a0-b2df-85d5be20616f", name: "Vancrest of New Carlisle", city: "New Carlisle", state: "OH", timezone: "America/New_York" },
  { id: "95012a86-4d0d-4b32-97cc-931898d93d10", name: "Vancrest of Payne - SNF", city: "Payne", state: "OH", timezone: "America/New_York" },
  { id: "4ee43d33-4ae2-4210-9fd3-90fd8509f0a3", name: "Vancrest Upper Valley", city: "Ohio", state: "OH", timezone: "America/New_York" },
  { id: "6e01feb1-6454-4b7d-924d-9604a9195ac8", name: "Vancrest Upper Valley", city: "Ohio", state: "OH", timezone: "America/New_York" },
  { id: "fb909737-8c36-457a-bc00-07abe36e97aa", name: "Vibrant Living", city: "Houston", state: "TX", timezone: "America/Chicago" },
  { id: "9ee1ccfa-e634-4877-8c4d-ddf897b4b546", name: "Warren Health Care", city: "Ohio", state: "OH", timezone: "America/New_York" },
  { id: "2ccd93da-4bcf-453d-ad02-9cb1409acda6", name: "Will-O-Bell", city: "Texas", state: "TX", timezone: "America/Chicago" },
  { id: "c54412d5-28f1-46f3-a8a4-bb81578d50be", name: "Windsor Rehabilitation and Healthcare", city: "Terrell", state: "TX", timezone: "America/Chicago" }
];

// ORG_MAPPING dictionary constructed from the comprehensive facility list
export const ORG_MAPPING: Record<string, string> = {};
FACILITY_LIST.forEach(fac => {
  ORG_MAPPING[fac.id] = fac.name;
});

// Helper functions for timezone retrieval
export function getFacilityTimezone(fIdOrName: string): string {
  if (!fIdOrName) return "America/Chicago";
  
  // Try matching by precise ID
  const matchById = FACILITY_LIST.find(f => f.id.toLowerCase() === fIdOrName.toLowerCase());
  if (matchById) return matchById.timezone;

  // Try matching by name
  const normSearch = fIdOrName.toLowerCase().replace(/[^a-z0-9]/g, '');
  const matchByName = FACILITY_LIST.find(f => {
    const normCellName = f.name.toLowerCase().replace(/[^a-z0-9]/g, '');
    return normCellName.includes(normSearch) || normSearch.includes(normCellName);
  });
  
  return matchByName ? matchByName.timezone : "America/Chicago";
}

export function getFacilityDetails(fIdOrName: string): FacilityDetails | undefined {
  if (!fIdOrName) return undefined;
  
  // Precise ID
  const matchById = FACILITY_LIST.find(f => f.id.toLowerCase() === fIdOrName.toLowerCase());
  if (matchById) return matchById;

  // Normalized Name
  const normSearch = fIdOrName.toLowerCase().replace(/[^a-z0-9]/g, '');
  return FACILITY_LIST.find(f => {
    const normCellName = f.name.toLowerCase().replace(/[^a-z0-9]/g, '');
    return normCellName.includes(normSearch) || normSearch.includes(normCellName);
  });
}

export const WIFI_RSSI_THRESHOLDS = {
  EXCELLENT: -50,
  GOOD: -60,
  FAIR: -70,
  WEAK: -80,
  POOR: -90,
};

export const FSR_THRESHOLDS = {
  EXCELLENT: 800,
  GOOD: 600,
  MARGINAL: 400,
  POOR: 200,
  CRITICAL: 0,
};

export const ANALYSIS_RULES = {
  CRITICAL: {
    SHEET_DISCONNECTED: "SHEET1=DISCONNECTED for >3 cycles",
    ZERO_PIPELINE: "No daq/precompute/xdb logs for >1 hour",
    UPLOAD_STUCK: "Upload Stuck for same device in >5 events within 30 min",
    NOT_DEFINED: "Device not registered in pod config map",
  },
  WARNING: {
    PERSISTENT_LOW_FSR: "FSR avg < 400 for >5 consecutive cycles",
    LOW_CONFIDENCE: "HeartRateConfidence AND BreathRateConfidence Low",
    POOR_WIFI: "WIFI_RSSI < -80 dBm for >50% of readings in 1h",
    WIFI_AUTH_FAILURES: "WIFI_STAT REASON(2) or REASON(4) >3 times in 1h",
    LOW_VITALS_QUALITY: "VitalsQuality=Low > 20% of records in 24h",
    PIPELINE_DROP: "Started Precompute > Finished Precompute by >5% in 1h",
  },
};

export interface FacilityGroup {
  name: string;
  ids: string[];
}

export const FACILITY_GROUPS: FacilityGroup[] = [
  {
    name: "Gulf Coast LTC Partners Inc.",
    ids: [
      "126583c6-720c-4d4e-8711-d1442f102146",
      "bfa52474-674d-4ec7-94c3-6066e470a5f8",
      "136adb76-b9b9-44f4-bd29-a495db672340",
      "e04a760a-f122-4843-8864-b417ab772824",
      "cb1c528a-d5b8-45bc-8c4c-17f8772d6682",
      "129e9aa7-8674-4799-854c-f943fb882c23",
      "5e9abfd5-62c1-404c-8d38-56c7ac38f23e",
      "c02b0db1-ee27-4499-b562-64bdb9d02dac",
      "fff09630-0963-4ad1-8213-b737476e27b4",
      "95904eb7-239a-413d-89b6-dad70564b009",
      "7f5df045-ffe9-4b0f-8c14-06ee66ddcdc5",
      "5574be35-14de-415f-adc4-f70bf19fd76f",
      "efb7694f-0447-44f7-93f5-55e42feeed2b",
      "5ec794e9-0db0-44f5-af54-3e7c1bb143f4"
    ]
  },
  {
    name: "JAG Healthcare Inc.",
    ids: [
      "f972da23-ea49-40e0-b31e-a860167c3b08",
      "ada96831-bda3-4597-8020-cd95ceecf99e",
      "d894f45c-794a-4429-9215-0b5cf18f8dff",
      "d2144a1e-3739-461f-bcd7-00cf9d8a9994",
      "d3d3b762-cb03-4c9c-859a-df3fb8ea4ce9",
      "46aa5582-e3a4-4b5e-98dd-f2d1c7245a91",
      "191f2016-1ce2-40da-8857-7323db928561",
      "9c831730-7dfb-40a3-9d62-a779525a92a0",
      "0b41b1c3-5af3-4d8d-a566-f1604adbfdbd",
      "ebad38db-2fe5-4099-abea-841a47be4086"
    ]
  },
  {
    name: "Eduro Healthcare, LLC",
    ids: [
      "5d53d8c0-fc0e-47fe-80fa-47c600315b5a",
      "806434a3-37f9-4c69-be13-73c6686a566a",
      "f19f8a05-1c5d-4e14-8fef-7818f06f2e93",
      "e3e83bfe-d10d-4fb1-92df-47ecbef4211a",
      "bcf2175c-4da3-4bf3-a120-d123e42c2299",
      "73294ba2-e2ff-4b02-aa1e-2cb4df2ab241"
    ]
  },
  {
    name: "FOX NURSING HOME CORP.",
    ids: [
      "90409a9f-2ca6-48b2-baad-e69705a3e6c0",
      "eb9a3e3c-46ee-40c5-9087-f955cdbe88fe",
      "2e41da85-dcae-47ce-add2-bc7fdc46da78"
    ]
  },
  {
    name: "APOLLOHCM LLC",
    ids: [
      "743f0314-7bd1-4146-8f6e-64e58af58e7f",
      "ac3148c8-d8b9-41c8-9654-b73323f626a2",
      "9a0aefb4-8cf3-460d-85fd-dcf2b9a7be8e",
      "6daef2eb-3fb2-4fa2-be9f-1e67fa42d7cd"
    ]
  },
  {
    name: "VERED HEALTHCARE GROUP LLC",
    ids: [
      "c4fd5a94-c88f-4b4b-b5d4-d3ce77a9d0be",
      "c2b3e811-de1a-4ab2-850f-5a676b29de1a",
      "1b75a7ff-dfad-4235-9854-3c6607e4cb9c"
    ]
  },
  {
    name: "EVERGREEN HEALTHCARE, LLC",
    ids: [
      "a5570e02-62a5-45df-8713-b85c775383fd",
      "685576d8-9862-4eac-ac1b-fa24bab88052"
    ]
  },
  {
    name: "Ensign Services Inc",
    ids: [
      "fd20c886-ebb4-48ee-93f8-8f154c35a78f",
      "98b4c7aa-cd37-4d33-ae3d-5e575e91368b"
    ]
  },
  {
    name: "Independent ALF",
    ids: [
      "8c0e351f-c271-4f55-b8c3-4f2aa0897e49",
      "3c367e12-dc47-4c5c-81d2-adf48d708eb6",
      "5869d8e7-722c-4b00-85d9-ce45ca8d9d8c",
      "87cd759d-0ab6-4730-98c6-f0537e00504a"
    ]
  },
  {
    name: "Cascade Health Services, L.L.C.",
    ids: [
      "ee5f55d8-8ef3-4052-9924-64409bea2f47",
      "a48c2ccf-ae62-4974-a5b5-588eb1f9406d"
    ]
  }
];
