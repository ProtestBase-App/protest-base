/**
 * English Translations
 *
 * Comprehensive English translations for the ProtestBase app.
 * This file implements the LocaleData structure for the 'en' locale.
 */

import { LocaleData } from '@/types/i18n.types';

const en: LocaleData = {
  // ============================================
  // Tabs - Bottom tab bar labels
  // ============================================
  tabs: {
    home: 'Calendar',
    explore: 'Explore',
    map: 'Map',
    more: 'More',
  },

  // ============================================
  // Maps - Map tab (events on a map)
  // ============================================
  maps: {
    title: 'Map',
    actionCount: {
      one: '1 action',
      other: '{{count}} actions',
    },
    actionCountNone: 'No actions',
    timeAll: 'All',
    timeToday: 'Today',
    timeWeek: '7 days',
    today: 'Today',
    actionType: 'Action type',
    postalCode: 'Postal code',
    searchPostalCode: 'Search a postal code...',
    filterApplyCount: {
      one: 'See 1 action',
      other: 'See {{count}} actions',
    },
    filterApplyNone: 'No results',
    emptyTitle: 'No actions with these filters',
    resetFilters: 'Reset filters',
    mapUnavailable: 'The map is not available on this device',
    zoomIn: 'Zoom in',
    zoomOut: 'Zoom out',
    nearMe: 'Near me',
  },

  // ============================================
  // Home area - "Near me" without GPS
  // ============================================
  homeArea: {
    title: 'Home area',
    settingsRow: 'Home area',
    scopeChip: 'My area',
    pickerPlaceholder: 'Search a city, province or region…',
    clear: 'Clear home area',
    empty:
      'Pick your area to sort nearby protests first and center the map there. No GPS. Your choice is stored only on this device.',
  },

  // ============================================
  // Filters - Filter screens and options
  // ============================================
  filters: {
    title: 'Filters',
    country: 'Country',
    countryAll: 'All',
    location: 'Location',
    date: 'Date',
    organization: 'Organization',
    category: 'Category',
    today: 'Today',
    tomorrow: 'Tomorrow',
    thisWeek: 'This Week',
    thisWeekend: 'This Weekend',
    thisMonth: 'This Month',
    confirmFilters: 'Confirm Filters',
    searchPlaceholder: 'Type at least 2 characters to search...',
    searchOrganizations: 'Search organizations...',
    loadingOrganizations: 'Loading organizations…',
    postalCodesCount: '{{count}} postal codes',
    selectionTooBroad: 'Selection too broad. Pick fewer or smaller areas.',
  },

  // ============================================
  // Categories - Event categories
  // ============================================
  categories: {
    protest: 'Protest',
    act: 'Act',
    learn: 'Learn',
    support: 'Support',
    strike: 'Strike',
  },

  // ============================================
  // Common - General UI elements
  // ============================================
  common: {
    saving: 'Saving…',
    publishing: 'Publishing…',
    ok: 'OK',
    cancel: 'Cancel',
    save: 'Save',
    delete: 'Delete',
    loading: 'Loading...',
    loadingCurrentWord: 'Loading. Current word: {{word}}',
    error: 'Error',
    success: 'Success',
    back: 'Back',
    next: 'Next',
    done: 'Done',
    close: 'Close',
    confirm: 'Confirm',
    yes: 'Yes',
    no: 'No',
    required: 'Required',
    optional: 'Optional',
    search: 'Search',
    filter: 'Filter',
    clear: 'Clear',
    clearAll: 'Clear all',
    apply: 'Apply',
    reset: 'Reset',
    refresh: 'Refresh',
    retry: 'Retry',
    submit: 'Submit',
    edit: 'Edit',
    create: 'Create',
    update: 'Update',
    view: 'View',
    share: 'Share',
    report: 'Report',
    help: 'Help',
    welcome: 'Welcome',
    seeAll: 'See All',
    viewAll: 'View All',
    learnMore: 'Learn More',
    getStarted: 'Get Started',
    continue: 'Continue',
    skip: 'Skip',
    tryAgain: 'Try Again',
    goBack: 'Go Back',
    dismiss: 'Dismiss',
    noResultsFound: 'No results found',
    tryAdjustingSearch: 'Try adjusting your search term',
    invalidDateError: 'Invalid date. Cannot add to calendar.',
  },

  // ============================================
  // Connectivity - Offline awareness
  // ============================================
  connectivity: {
    banner: "You're offline. Showing saved content.",
    actionUnavailableOffline: "You're offline. Connect to the internet to do this.",
    cannotRefreshOffline: "Can't refresh while offline. Showing the events you already have.",
  },

  // ============================================
  // Template - Event template management
  // ============================================
  template: {
    // Titles
    createTitle: 'New template',
    editTitle: 'Edit template',

    // Subtitles and descriptions
    createSubtitle:
      'Save your event details as a reusable template to speed up future event creation.',
    eventDetailsSection: 'Event Details to Save',
    eventDetailsHelper: 'Fill in the event details you want to reuse. All fields are optional.',
    imageHelper:
      'Add up to 5 images. They are saved with this template and added to events you create from it',

    // Field labels
    nameLabel: 'Template name *',
    descriptionLabel: 'Template description (optional)',
    namePlaceholder: 'e.g. Monthly housing vigil',
    descriptionPlaceholder: 'What is this template for?',

    // Buttons
    saveButton: 'Save template',
    deleteButton: 'Delete Template',

    // Success messages
    createdSuccess: 'Template saved successfully!',
    updatedSuccess: 'Template updated successfully!',
    deletedSuccess: 'Template deleted successfully!',

    // Error messages
    nameMissing: 'Please enter a template name.',
    dataTooLong: 'This template is too long to save. Shorten the description.',
    volunteerDescMissing: 'Please describe how volunteers can help.',
    saveFromEventTitle: 'Save as template',
    saveFromEventDesc: "Reuse this event's details later",
    keepGroup: 'Keep',
    datesNeverSaved: 'Dates are never saved in a template.',
    partText: 'Title and text',
    partLocation: 'Location',
    nameHelp: 'Only your organization sees this name.',
    dateAsked: 'Date and time',
    dateAskedHint: 'You pick these when you use the template',

    // Delete confirmation
    deleteConfirmTitle: 'Delete Template',
    deleteConfirmMessage:
      'Are you sure you want to delete "{{name}}"? This action cannot be undone.',

    // Loading states
    deleting: 'Deleting template...',
  },

  // ============================================
  // Create Event Options
  // ============================================
  createEventOptions: {
    startGroup: 'Start',
    templatesGroup: 'Your templates',
    resume: 'Resume',
    unfinished: 'Unfinished',
    untitled: 'Untitled event',
    blankTitle: 'Plan a new action',
    blankSubtitle: 'Start from a blank event',
    templateTitle: 'Use a template',
    templateSubtitle: 'Start from saved event details',
  },

  // ============================================
  // Event Edit
  // ============================================
  eventEdit: {
    title: 'Edit Event',
    successMessage: 'Event edited successfully!',
    mandatoryFieldsError: 'Please fill in all mandatory fields.',
    invalidTimeRangeError: 'End time cannot be before the Start time',
    closeAccessibilityLabel: 'Close edit event screen',
    discardTitle: 'Discard changes?',
    discardMessage: 'You have unsaved changes. If you leave now, they will be lost.',
    keepEditing: 'Keep editing',
    discardConfirm: 'Discard',
    // Under the date field of a date-only event. Picking a clock time is what
    // turns it into a normal timed event — there is no toggle.
    allDayHint: 'No start time set. Pick one to give this event a time.',
  },

  // ============================================
  // Auth - Authentication & user access
  // ============================================
  auth: {
    signIn: 'Log in',
    signOut: 'Sign Out',
    signUp: 'Sign Up',
    email: 'Email',
    password: 'Password',
    forgotPassword: 'Forgot password?',
    resetPassword: 'Reset Password',
    emailPlaceholder: 'Enter your email',
    passwordPlaceholder: 'Enter your password',
    signInButton: 'Sign In',
    signInWithPasskey: 'Sign in with a passkey',
    passkeyNoneOnPhone:
      "There's no ProtestBase passkey on this phone. Sign in with your email address.",
    passkeyUnsupported: "This phone can't use passkeys. Sign in with your email address.",
    passkeyFailed: "The passkey couldn't be used. Try again, or sign in with your email address.",
    passkeyNotRecognized:
      "That passkey couldn't sign you in. Try again, or sign in with your email address.",
    signInSuccess: 'User signed in successfully',
    signInError: 'Failed to sign in. Please check your credentials.',
    logoutSuccess: 'Successfully signed out',
    logoutError: 'Failed to sign out. Please try again.',
    sessionExpired: 'Session Expired',
    invalidCredentials: 'Invalid email or password',
    emailRequired: 'Email is required',
    passwordRequired: 'Password is required',
    invalidEmail: 'Please enter a valid email address',
    fillAllFields: 'Please fill in all fields',
    accountDisabledMessage:
      'This account has been disabled. If you think this is a mistake, contact ProtestBase.',
    resetPasswordTitle: 'Reset Password',
    resetPasswordDescription:
      'We will send you an email with the instructions to reset your password',
    resetPasswordPlaceholder: 'your.email@example.com',
    resetPasswordSend: 'Send',
    resetPasswordSending: 'Sending...',
    resetPasswordSuccess: 'Password reset instructions sent to your email',
    resetPasswordError: 'Failed to send reset instructions. Please try again.',
    tryAgainIn: 'Try again in {{seconds}}s',
    noAccount: "Don't have an account?",
    requestAccess: 'Request it here',
    resetPasswordCheckEmail: 'Check your email',
    resetPasswordHowItWorks: "Here's how it works:",
    resetPasswordStep1: '1. Enter your email below',
    resetPasswordStep2: '2. Check your inbox for a reset link',
    resetPasswordStep3: '3. Open the link to set a new password on our website',
    resetPasswordStep4: '4. Come back here and sign in',
    resetPasswordSentTo: 'We sent a reset link to:',
    resetPasswordNextSteps:
      'Open the link to set a new password on our website. Once done, come back here and sign in.',
    resetPasswordCheckSpam: "Didn't receive it? Check your spam folder.",
    resetPasswordGotIt: 'Got it',
    firstTimeLogin: 'Login for first time?',
    firstTimeTitle: 'Set Your Password',
    firstTimeHowItWorks: "Here's how to get started:",
    firstTimeStep1: '1. Enter the email linked to your account below',
    firstTimeStep2: '2. Check your inbox for a password setup link',
    firstTimeStep3: '3. Open the link to create your password on our website',
    firstTimeStep4: '4. Come back here and sign in',
    firstTimeSentTo: 'We sent a password setup link to:',
    firstTimeNextSteps:
      'Open the link to create your password on our website. Once done, come back here and sign in.',
    troubleSigningInTitle: 'Trouble signing in?',
    troubleSigningInBody: 'Reset your password to get back in.',
    migrationBannerTitle: 'Password Reset Required',
    migrationBannerMessage:
      'We recently migrated our systems to improve security. Your previous password will no longer work.',
    migrationBannerAction: 'Reset Password',
  },

  // ============================================
  // Two-step verification: sign-in step, setup, step-up
  // ============================================
  mfa: {
    challengeTitle: 'Two step verification',
    challengeIntro: 'Enter the 6 digits from your authenticator app.',
    recoveryIntro: 'Enter one of your recovery codes. Each code works once.',
    enrollPasskeyIntro:
      'ProtestBase now asks for a second step when you sign in. Use a passkey on this phone: there are no codes to type.',
    enrollWithPasskey: 'Use a passkey',
    enrollWithAuthenticator: 'Use an authenticator app instead',
    enrollPasskeyFailed: "The passkey couldn't be set up. Try again, or use an authenticator app.",
    backupOfferTitle: 'Add an authenticator app?',
    backupOfferNoPasskey:
      "Your passkey isn't on this phone, so you signed in with a recovery code. Add an authenticator app to this phone and you won't need one next time.",
    backupOfferAfterPasskey:
      'Your passkey is set up. Add an authenticator app as a backup in case you lose this phone.',
    backupOfferLater: 'Not now',
    backupOfferLaterTitle: 'You can add it later',
    backupOfferLaterMessage:
      'Add an authenticator app any time under More, Account, Two step verification.',
    settingsTitle: 'Two step verification',
    settingsIntro:
      'After your password, ProtestBase asks for a second step. Keep a backup method in case you lose this phone.',
    settingsOff: 'Two step verification is off for your account.',
    methodAuthenticator: 'Authenticator app',
    methodPasskey: 'Passkey',
    passkeySynced: 'Synced to your other devices',
    passkeyOneDevice: 'On one device only',
    addedOn: 'Added {{date}}',
    addedOnAt: 'Added {{date}} at {{time}}',
    lastUsedToday: 'Last used today at {{time}}',
    lastUsedOn: 'Last used {{date}}',
    notUsedYet: 'Not used yet',
    remove: 'Remove',
    recoveryCodesLeft: {
      zero: 'No recovery codes left',
      one: '1 recovery code left',
      other: '{{count}} recovery codes left',
    },
    newRecoveryCodes: 'Get new recovery codes',
    addAuthenticator: 'Add an authenticator app',
    addPasskey: 'Add a passkey',
    stepUpTitle: "Confirm it's you",
    stepUpPasswordIntro: 'Enter your password to change how you sign in.',
    removeTitle: 'Remove this method?',
    removeMessage:
      "You won't be able to use it to sign in any more. Your other devices will be signed out.",
    regenerateTitle: 'Get new recovery codes?',
    regenerateMessage: 'Your current recovery codes will stop working.',
    lastFactorRequired:
      'Two step verification is required for your account. Add another method before you remove this one.',
    lastAuthenticatorRequired:
      'This is your only authenticator app next to your passkeys. Remove the passkeys first, or add another authenticator app.',
    authenticatorRequiredTitle: 'Add an authenticator app first',
    authenticatorRequiredMessage:
      'You can add a passkey once your account has an authenticator app.',
    passkeyAlreadyOnPhone: 'This phone already has a passkey for your account.',
    passkeyCannotCreate: "This phone can't create passkeys.",
    passkeyAddFailed: "The passkey couldn't be added. Try again.",
    addAuthenticatorTitle: 'Add an authenticator app',
    addAuthenticatorIntro:
      'Add ProtestBase to your authenticator app, then enter the code it shows to finish.',
    addPasskeyTitle: 'Add a passkey',
    addPasskeyIntro: "Your phone asks you to confirm it's you, the same way you unlock it.",
    createPasskey: 'Create passkey',
    noticeAuthenticatorAdded: 'Your authenticator app is set up.',
    noticePasskeyAdded: 'Your passkey is set up.',
    noticeRemoved: 'The method was removed.',
    noticeNewCodes: 'Your new recovery codes are active.',
    noticeOtherSessions: 'You were signed out on your other devices.',
    loadFailed: "Your ways to sign in couldn't be loaded.",
    usePasskey: 'Use your passkey',
    orEnterCode: 'Or enter a code',
    passkeyFailed: "The passkey couldn't be used. Try again, or enter a code.",
    passkeyRejected: "That passkey wasn't accepted.",
    passkeyUnsupported:
      "This account has a passkey, but this phone can't use passkeys. Enter a code instead.",
    passkeyNotOnDevice: "There's no passkey for this account on this phone. Enter a code instead.",
    passkeyUnavailable:
      "The passkey for this account can't be used right now. Enter a code instead.",
    codeLabel: 'Code',
    codePlaceholder: '123456',
    recoveryCodeLabel: 'Recovery code',
    recoveryCodePlaceholder: 'ABCDE-23456',
    verify: 'Verify',
    useRecoveryCode: 'Use a recovery code instead',
    useAuthenticator: 'Use the code from your app instead',
    backToSignIn: 'Back to sign in',
    invalidCodeFormat: 'Enter the 6 digits shown in your authenticator app.',
    invalidRecoveryFormat: 'A recovery code has 10 letters and numbers, like ABCDE-23456.',
    wrongCode: 'That code is incorrect or has expired.',
    attemptsLeft: {
      one: '1 attempt left.',
      other: '{{count}} attempts left.',
    },
    // The lock is on the account, so on a shared account someone else's codes can cause it.
    blocked:
      'This account is temporarily locked after too many incorrect codes, which may have come from someone else who uses it. Try again later.',
    lockedFor: {
      one: 'This account is locked after too many incorrect codes, which may have come from someone else who uses it. Try again in 1 minute.',
      other:
        'This account is locked after too many incorrect codes, which may have come from someone else who uses it. Try again in {{count}} minutes.',
    },
    expiredTitle: 'Sign in timed out',
    expiredMessage: 'Signing in took too long. Sign in again.',
    setupExpiredMessage:
      "This setup took too long. Sign in again to start over. If you added ProtestBase to your authenticator app, delete that entry: its codes won't work.",
    alreadyEnrolledTitle: 'Already set up',
    // Codes from an entry that was never confirmed count as wrong, and enough of them lock the account.
    alreadyEnrolledMessage:
      "Two step verification was just set up for this account, perhaps by someone else who uses it. Sign in again with a code from the authenticator app used for that setup, or with a recovery code. If you added ProtestBase to your app here, delete that entry: its codes won't work.",
    recoveryCodesLowTitle: 'Few recovery codes left',
    recoveryCodesLow: {
      zero: "You've used your last recovery code. From now on, you can only sign in with your authenticator app.",
      one: "You have 1 recovery code left. Once it's used, you can only sign in with your authenticator app.",
      other:
        "You have {{count}} recovery codes left. Once they're used, you can only sign in with your authenticator app.",
    },
    recoveryCodesLowPasskey: {
      zero: "You've used your last recovery code, and your passkey isn't available on this phone. To sign in here again, create new recovery codes on the ProtestBase website.",
      one: "You have 1 recovery code left, and your passkey isn't available on this phone. Create new recovery codes on the ProtestBase website before you use it.",
      other:
        "You have {{count}} recovery codes left, and your passkey isn't available on this phone. Create new recovery codes on the ProtestBase website before they run out.",
    },
    recoveryCodeUsedTitle: 'You used a recovery code',
    recoveryCodeUsed: {
      zero: "You've used your last recovery code. If you no longer have your authenticator app, set up a new one in Two step verification.",
      one: 'You have 1 recovery code left. If you no longer have your authenticator app, set up a new one in Two step verification.',
      other:
        'You have {{count}} recovery codes left. If you no longer have your authenticator app, set up a new one in Two step verification.',
    },
    enrollTitle: 'Set up two step verification',
    enrollIntro:
      "ProtestBase now asks for a code from an authenticator app when you sign in. Set it up once on this phone. If your app already has a ProtestBase entry for this account from an earlier setup, delete it: its codes won't work.",
    stepAddTitle: '1. Add ProtestBase to your authenticator app',
    openAuthenticator: 'Add to authenticator app',
    openAuthenticatorHelp:
      "This opens the app your phone uses for verification codes. If ProtestBase doesn't appear there, or you use another app, add it with the setup key below.",
    noAuthenticatorTitle: 'No authenticator app found',
    noAuthenticatorMessage:
      'No app on this phone could open the setup link. Install an authenticator app, or add ProtestBase to yours with the setup key below.',
    manualKeyLabel: 'Setup key',
    manualKeyHelp:
      'Copy the key, then paste it where your authenticator app lets you enter a key manually. If it asks for a name, use ProtestBase.',
    copyKey: 'Copy key',
    showQrCode: 'Show a QR code for another device',
    hideQrCode: 'Hide the QR code',
    qrCodeLabel: 'QR code to add ProtestBase to an authenticator app',
    keyCopied: 'Key copied',
    copyFailed: "Couldn't copy. Try again.",
    stepCodeTitle: '2. Enter the 6 digits your app shows',
    confirm: 'Confirm',
    setupFailed: "Couldn't start the setup. Check your connection and try again.",
    recoveryCodesTitle: 'Save your recovery codes',
    recoveryCodesIntro:
      "If you lose your authenticator app, each code lets you sign in once. Keep them somewhere safe, such as a password manager: you won't see them again.",
    copyRecoveryCodes: 'Copy codes',
    recoveryCodesCopied: 'Codes copied',
    shareRecoveryCodes: 'Share codes',
    recoveryCodesShareTitle: 'ProtestBase recovery codes',
    savedRecoveryCodes: "I've saved them",
    reauthTitle: "Confirm it's you",
    reauthIntro: 'To delete your account, enter the 6 digits from your authenticator app.',
    reauthRecoveryIntro: 'To delete your account, enter one of your recovery codes.',
    reauthExpired: 'That took too long. Enter a new code.',
  },

  // ============================================
  // Home - Calendar/saved events screen
  // ============================================
  home: {
    refreshFailed: 'Refresh Failed',
    refreshFailedMessage: 'Unable to refresh events. Please check your connection and try again.',
    viewToggleMonth: 'Month',
    viewToggleAgenda: 'Agenda',
    dayEventCount: {
      one: '1 protest',
      other: '{{count}} protests',
    },
    emptyDayTitle: 'No protests on this day',
    emptyFilteredTitle: 'No results with these filters',
    nextEventPill: 'Next: {{date}}',
    multiDayBadge: {
      one: '{{count}} day',
      other: '{{count}} days',
    },
    dayProgress: 'Day {{index}}/{{total}}',
    inProgressBadge: 'Ongoing',
    going: 'going',
    typesCount: '{{count}} types',
    savedOnlyTitle: 'Saved only',
    savedOnlySubtitle: 'My personal calendar',
    savedChip: 'Saved',
    helpNeededSubtitle: 'Actions looking for volunteers',
    filterApplyCount: {
      one: 'See 1 protest',
      other: 'See {{count}} protests',
    },
    filterApplyNone: 'No results',
    openFilters: 'Open filters',
    previousMonth: 'Previous month',
    nextMonth: 'Next month',
  },

  // ============================================
  // Explore - Event discovery screen
  // ============================================
  explore: {
    searchPlaceholder: 'Search for a protest',
    noResults: 'No Events Found',
    noResultsMessage:
      "We couldn't find any events matching your search. Try adjusting your filters or search terms.",
    filterTitle: 'Filter Events',
    categories: 'Categories',
    dateRange: 'Date Range',
    location: 'Location',
    organization: 'Organization',
    helpTitle: 'How to Use Explore',
    helpDescription:
      'Use the search bar to find events by keyword, or apply filters to narrow your results by category, date, location, or organizer.',
    refreshFailed: 'Refresh Failed',
    refreshFailedMessage: 'Unable to refresh events. Please check your connection and try again.',
    saveError: 'Failed to update saved events. Please try again.',
    emptyTitle: 'Nothing Scheduled Yet',
    emptySubtitle: "Organizers haven't created any upcoming events. Check back soon!",
  },

  // ============================================
  // More - Additional features hub
  // ============================================
  more: {
    // Section Headers
    resources: 'Resources',
    account: 'Account',
    settings: 'Settings',
    devTools: 'Dev Tools',

    // Action Buttons
    createEvent: 'Create Event',
    createNewEvent: 'Create New Event',
    myEvents: 'My Events',
    draftEvents: 'Draft Events',
    draftEventsEmpty: 'No draft events yet',
    becomeOrganizer: 'Become an Organizer',
    giveFeedback: 'Give Feedback',
    about: 'About',
    termsAndConditions: 'Terms & Conditions',
    termsPrivacy: 'Terms & Privacy',
    accountInfo: 'Account Information',
    deleteAccount: 'Delete Account',
    logout: 'Log Out',
    createFakeEventDev: 'Create Fake Event (Dev)',
    creating: 'Creating...',

    // Organizer hub (More tab redesign)
    upcoming: 'Upcoming',
    past: 'Past',
    drafts: 'Drafts',
    templates: 'Templates',
    identitySubtitleOrganizer: 'Organizer · Account & profile',
    identitySubtitle: 'Account & profile',
    becomeOrganizerBody:
      'Create actions, rally supporters and manage your events. Free for grassroots organizations.',
    alreadyOrganizing: 'Already organizing?',
    signIn: 'Sign in',
    logoutConfirmTitle: 'Log Out',
    logoutConfirmMessage: 'Are you sure you want to log out?',
    versionLabel: 'ProtestBase v{{version}}',

    // Alerts
    logoutError: 'Failed to log out. Please try again.',
    privacyCenter: 'Privacy Center',
  },

  // ============================================
  // Events - Event detail & actions
  // ============================================
  events: {
    // Event Detail Labels
    title: 'Event Title',
    viewImage: 'View event image',
    description: 'Description',
    date: 'Date',
    time: 'Time',
    // Shown instead of a clock time when the event is date-only (all_day).
    allDay: 'All day',
    location: 'Location',
    organizer: 'Organizer',
    organizedBy: 'Organized by',
    organizers: 'Organizers',
    category: 'Category',
    attendees: 'Attendees',
    waysToHelp: 'Ways to Help',
    coOrganizers: 'Organized with',
    attention: 'Attention',
    moreInfo: 'More Info',

    // Actions
    save: 'Save',
    saved: 'Saved',
    unsave: 'Unsave',
    share: 'Share',
    report: 'Report Event',
    addToCalendar: 'Add to Calendar',
    getDirections: 'Get Directions',
    viewOnMap: 'View on map',

    // Confirmations
    saveSuccess: 'Event saved to your calendar',
    unsaveSuccess: 'Event removed from your calendar',
    reportSubmitted: 'Report submitted successfully',
    eventSaved: 'Event Saved',
    eventUnsaved: 'Event Unsaved',

    // Delete
    deleteButton: 'Delete Event',
    deleteConfirmTitle: 'Delete Event',
    deleteConfirmMessage:
      'Are you sure you want to delete "{{name}}"? This action cannot be undone.',
    deleting: 'Deleting event...',

    // Badges & Labels
    views: 'Views',
    helpWanted: 'Help Wanted',

    // Redesigned event detail — sticky bar
    saveEvent: 'Save',
    savedEvent: 'Saved',
    directions: 'Directions',

    // Creator mode — sticky bar
    manage: 'Manage',
    editEvent: 'Edit Event',

    // Creator mode — nav pill
    modifyPill: 'Edit',

    // Creator mode — stats banner
    yourEvent: 'YOUR EVENT',
    viewCount: 'Views',
    savesCount: 'Saves',

    // Organizer row
    viewProfile: 'View profile',

    // Creator action sheet
    editDetails: 'Edit details',
    editDetailsDesc: 'Title, date, location, description',
    notifyParticipants: 'Notify participants',
    notifyParticipantsDesc: 'Send an update',
    visitorPreview: 'Visitor preview',
    visitorPreviewDesc: 'See as a normal user',
    cancelEvent: 'Cancel event',
    cancelEventDesc: "This can't be undone",
    comingSoon: 'Coming soon',

    // Cancellation / lifecycle banners
    cancelledBadge: 'Cancelled',
    cancelledBanner: 'This event has been cancelled',
    cancelledReasonLabel: 'Reason',
    cancelledNoReason: 'No reason given',
    pastBadge: 'Past event',
    cancelConfirmTitle: 'Cancel this event?',
    cancelConfirmMessage: "The event will be marked as cancelled. This can't be undone.",
    cancelAction: 'Cancel event',
    keepActive: 'Keep event',
    cancelSuccess: 'Event cancelled',
    alreadyCancelled: 'This event has already been cancelled.',
    cancelError: 'Could not cancel the event. Please try again.',

    // Event detail loading
    detailNotFound: 'Event not found. It may have been deleted.',
    detailNetworkError: 'Could not reach the server. Check your internet connection and try again.',
    detailLoadError: 'The event could not be loaded. Please try again.',

    // Like
    likeEvent: 'Like',
    likedEvent: 'Liked',
    likesCount: 'Likes',
  },

  // ============================================
  // Organizer Profile
  // ============================================
  organizer: {
    title: 'Organizer',
    upcomingEvents: 'Upcoming Events',
    seeAll: 'See all',
    events: 'Events',
    followers: 'Followers',
    rating: 'Rating',
    about: 'About',
    memberSince: 'Member since',
    verifiedOrganizer: 'Verified organizer',
    follow: 'Follow',
    following: '✓ Following',
    noUpcomingEvents: 'No upcoming events',
    report: 'Report this organizer',
    followComingSoon: 'Follow functionality coming soon',

    // Rich profile
    bio: 'About',
    noBio: 'No description available yet.',
    website: 'Website',
    location: 'Location',
    members: 'Members',
    loadError: 'Could not load organizer details',
    notFoundTitle: 'This organization no longer exists',
    notFoundBody: 'It has been removed, so its profile is no longer available.',
  },

  // ============================================
  // Create Event - Event creation form
  // ============================================
  createEvent: {
    // Organization Selection
    organization: 'Organization',
    selectOrganization: 'Select organization',
    organizationRequired: 'Please select an organization',

    // Section Headers
    basicInformation: 'BASIC INFORMATION',
    dateAndTime: 'DATE & TIME',
    locationSection: 'LOCATION',
    additionalInfo: 'Additional Information',
    mediaAndAdditionalDetails: 'MEDIA & ADDITIONAL DETAILS',

    // Field Labels
    title: 'Title',
    description: 'Description',
    category: 'Category',
    startTime: 'Start Time',
    endTime: 'End Time',
    country: 'Country',
    postalCode: 'Postal code',
    streetAddress: 'Street address',
    organizerName: 'Organizer Name',
    contactEmail: 'Contact Email',
    helpNeeded: 'Help Needed',
    helpDescription: 'What help do you need?',
    uploadImage: 'Photos',
    addCoverPhoto: 'Add a cover photo',
    eventLink: 'Event link',
    coOrganizers: 'Organized with',
    volunteering: 'Volunteers',
    volunteerRoles: 'How can people help?',
    disclaimer: 'Good to know',

    // Placeholders
    titlePlaceholder: 'Title of the Event',
    descriptionPlaceholder: 'What is it about, who should come?',
    selectCategory: 'Select a category',
    categoryPlaceholder: 'Select a category',
    pickDateTime: 'Pick date/time',
    pickStartDateTime: 'Pick start date/time',
    pickEndDateTime: 'Pick end date/time',
    countryPlaceholder: 'Select country',
    selectCountry: 'Select country',
    postalCodePlaceholder: 'Postal code',
    searchPostalCode: 'Search by postal code or municipality...',
    localityLabel: 'Town or village',
    searchLocality: 'Search a town or village...',
    communeLabel: 'Town or village',
    searchCommune: 'Search a town or postal code...',
    searchNoResults: 'No matches found',
    searchMinLength: 'Type at least {{count}} characters',
    streetAddressPlaceholder: 'Street name and number',
    // Address autocomplete
    addressSearchPlaceholder: 'Search for an address…',
    addressSearching: 'Searching…',
    addressNoResults: 'No matching addresses found',
    addressError: 'Could not search addresses. Please try again.',
    addressUnavailable: 'Address search is unavailable right now. You can still save.',
    clearStreetAddressAccessibilityLabel: 'Clear street address',
    // Postal confirmation card (filled state)
    postalFilledFromAddress: 'Set automatically from the address',
    postalChange: 'Change',
    changePostalAccessibilityLabel: 'Change postal code',
    organizerNamePlaceholder: 'Your organization name',
    contactEmailPlaceholder: 'contact@example.com',
    helpDescriptionPlaceholder: 'Describe what volunteers or help you need...',
    eventLinkPlaceholder: 'https://www.example.com',
    selectCoOrganizers: 'Select the groups organizing with you',
    volunteerRolesPlaceholder:
      'Example:\n\nWAYS TO HELP\n\n  WATER DISTRIBUTION\n    Role: Distribute water.\n    Arrive: 1:30 PM\n    Meet: Station B\nNo signup needed, just show up!',
    disclaimerPlaceholder: 'Important safety info, accessibility details, what to bring...',

    // Helper text
    categoryHelper: 'Helps people discover your event through filters',
    endTimeHelper: 'Leave blank if the event duration is flexible',
    locationHelper:
      'Search for the address and the postal code fills in automatically. You can also set it manually.',
    locationHelperLu: 'Search for the address, or pick the town or village below.',
    locationHelperFr: 'Pick the town or village, or search for the address.',
    imageHelper: "Add up to 5 images. The first one is your event's cover photo",
    eventLinkHelper: 'Share a link to your event page, registration form, or more information',
    coOrganizersHelper: 'Organizations collaborating on this event',
    maxCoOrganizers: 'You can add up to {{max}} groups organizing with you.',
    volunteerHelper: 'Let volunteers know how they can support your event',
    disclaimerHelper:
      'Important information attendees should know (safety, accessibility, requirements, etc.)',

    // Checkbox labels
    needHelpCheckbox: 'We need volunteers',

    // Labels
    selected: 'Selected',
    mainImageBadge: 'Main',

    // Validation Messages
    titleRequired: 'Event title is required',
    descriptionRequired: 'Description is required',
    categoryRequired: 'Please select a category',
    startTimeRequired: 'Start time is required',
    countryRequired: 'Country is required',
    postalCodeRequired: 'Postal code is required',
    streetAddressRequired: 'Street address is required',
    organizerNameRequired: 'Organizer name is required',
    contactEmailRequired: 'Contact email is required',
    contactEmailInvalid: 'Please enter a valid email address',
    invalidUrlFormat: 'Enter a valid link, like example.com.',
    disclaimerTooLong: 'Keep this to {{max}} characters.',
    volunteerTooLong: 'Keep this to {{max}} characters.',
    linkTooLong: 'Keep the link to {{max}} characters.',
    fromTemplate: 'From template: {{name}}',
    pickTheDate: 'Pick the date and time',
    onlyThingLeft: 'The only thing left',
    starts: 'Starts',
    ends: 'Ends',
    noSetEnd: 'No set end',
    endsAnotherDay: 'Ends another day',
    previousMonth: 'Previous month',
    nextMonth: 'Next month',
    hours: {
      one: '1 h',
      other: '{{count}} h',
    },
    publishCheckTitle: 'Publish this event?',
    publishCheckBody: 'It goes public right away on Explore, Map and Calendar.',
    publishNow: 'Publish now',
    timePlaceholder: 'Time',
    brusselsTime: '{{time}}, Brussels time',
    namePlaceholder: 'Name your action',
    byOrganization: 'by {{name}}',
    ownerCoOrganizerQuestion: 'Is {{name}} also organizing this event?',
    ownerCoOrganizerHelper:
      'This only changes what people see. With No, {{name}} is not listed as an organizer. Its members can still edit the event either way.',
    addDateTime: 'Add date and time',
    addPlace: 'Add a place',
    link: 'Link',
    where: 'Where',
    when: 'When',
    addMore: 'Add more',
    whenRange: '{{start}} to {{end}}',
    fixBeforePublishing: {
      one: '1 thing to fix before publishing',
      other: '{{count}} things to fix before publishing',
    },
    fixBeforeSaving: {
      one: '1 thing to fix before saving',
      other: '{{count}} things to fix before saving',
    },

    // Progress & Actions
    progressText: 'Required fields completed',
    stillNeeded: 'Still needed: {{fields}}',
    allRequiredFilled: 'All required fields are filled',
    neededFields: {
      title: 'title',
      description: 'description',
      category: 'category',
      date: 'date',
    },
    saveAsDraft: 'Save draft',
    publish: 'Publish event',
    creating: 'Creating Event...',
    updating: 'Updating Event...',

    // Template
    templateError: 'Template Error',
    templateErrorMessage:
      'Could not load template data. You can continue creating your event from scratch.',
    // Additional validation
    fillMandatoryFields: 'Please fill in all mandatory fields.',
    organizationsLoading: 'Please wait for organizations to load before submitting.',
    // Accessibility
    closeAccessibilityLabel: 'Close create event screen',
    progressAccessibilityLabel: 'Form progress: {{percentage}}% complete',
    removeImageAccessibilityLabel: 'Remove selected image',
    addImageAccessibilityLabel: 'Add an image to your event',
    imageAccessibilityHint: 'Opens photo library to select an image',
    moveImageLeftAccessibilityLabel: 'Move image earlier',
    moveImageRightAccessibilityLabel: 'Move image later',
    clearPostalCodeAccessibilityLabel: 'Clear postal code selection',
    clearCoOrganizersAccessibilityLabel: 'Clear the groups organizing with you',

    // Error messages for data loading
    postalCodeLoadError: 'Failed to load postal codes. Please try again.',
    imagePickerError: 'Failed to select image. Please try again.',
    imageProcessingError: {
      one: "We couldn't process one photo, so it wasn't added. Please try another one.",
      other: "We couldn't process {{count}} photos, so they weren't added. Please try other ones.",
    },
    maxImagesReached: 'You can add up to {{max}} images.',
  },

  // ============================================
  // My Events - User's created events
  // ============================================
  myEvents: {
    // Tabs
    upcoming: 'Upcoming',
    past: 'Past',
    all: 'All Events',

    // Empty States
    emptyUpcoming: 'No upcoming events',
    emptyUpcomingMessage: "You haven't created any upcoming events yet.",
    emptyUpcomingHelp: 'Events you publish will show up here until they end.',
    viewPastEvents: 'View past events',
    emptyPast: 'No Past Events',
    emptyPastMessage: "You don't have any past events.",
    emptyAll: 'No Events',
    emptyAllMessage: "You haven't created any events yet. Create your first event to get started!",

    // List Headers
    listHeaderUpcoming: 'Your Upcoming Events',
    listHeaderPast: 'Your Past Events',
    listHeaderAll: 'All Your Events',

    // Upcoming timeline (organizer redesign)
    today: 'Today',
    nowLabel: 'Now',
    nextUp: 'Next up',
    startsIn: {
      minutes: 'starts in {{count}} min',
      hours: 'starts in {{count}} h',
      days: {
        one: 'starts in {{count}} day',
        other: 'starts in {{count}} days',
      },
    },
    nextUpSimultaneous: '{{count}} events at {{time}}',
    eventCount: {
      one: '{{count}} event',
      other: '{{count}} events',
    },
    noLocationSet: 'no location set',
    addLocation: 'Add location',
    viewsPill: {
      one: '{{formatted}} view',
      other: '{{formatted}} views',
    },

    // Subtitles
    eventsScheduled: '{{count}} events scheduled',
    completedEvents: '{{count}} completed events',
  },

  // ============================================
  // Templates - Event template management
  // ============================================
  templates: {
    editTemplate: 'Edit Template',
    deleteTemplate: 'Delete Template',
    confirmDelete: 'Are you sure you want to delete this template? This action cannot be undone.',
    loadingTemplates: 'Loading templates',
    loadError: 'Failed to load templates',
    loadingTemplate: 'Loading template...',

    // Launchpad redesign (June 2026)
    subtitle: 'Start a new event in seconds',
    newTemplateTile: 'New template',
    newTemplateTileSub: 'Save details once, reuse them every time',
    newEventAction: 'New event',
    duplicate: 'Duplicate',
    copySuffix: '{{name}} (copy)',
    tileMenu: 'Template options',
    reusePastEvent: 'Reuse a past event',
    orReusePastEvent: 'Or reuse a past event',
    use: 'Use',
    placeholderCard: 'Your saved templates will appear here',
    hintDefault: 'Tap a template to create an event with its details already filled in.',
    hintEmpty: 'Using a past event creates a template from it automatically.',
  },

  // ============================================
  // Account - Account management
  // ============================================
  account: {
    title: 'Account Details',
    fullName: 'Full Name',
    email: 'Email',
    status: 'Status',
    accountStatus: 'Account Status',
    verified: 'Verified',
    unverified: 'Unverified',

    // Organization & Role
    organization: 'Organization',
    role: 'Role',
    roleOwner: 'Owner',
    roleMember: 'Member',
    roleAdmin: 'Admin',

    // Delete Account
    deleteTitle: 'Delete my account',
    deleteWarning: 'Deleting your account will:',
    deleteWarningItems: {
      loginInfo: 'Delete your log in info',
      accountInfo: 'Delete your account info',
    },
    // What happens to the user's organization; it follows the backend's deletion rules.
    deleteImpact: {
      checking: 'Checking your organization…',
      ownContent: 'Delete the events and templates you created, with their photos',
      orgDeleted:
        "Delete {{name}}, with all its events, drafts included, their photos and its templates, because you're its last member",
      orgKept:
        'Keep {{name}} for its other members, with all its events, their photos and its templates, including the ones you created',
      nameReplaced: 'Show {{name}} instead of your name on the events you created',
      ownerTransfer: 'Make the member who joined {{name}} first its owner',
      orgUnknown:
        "Delete your organization, with all its events, their photos and its templates, if you're its last member. If it has other members, it stays with them, with everything in it, and its name replaces yours",
      sharedHint:
        "To take your upcoming events and drafts out of {{name}}, delete them before you delete your account. Past events can't be deleted: they stay under {{name}}.",
    },
    deleteConfirmation: 'Enter your email to confirm',
    deletePasswordConfirmation: 'Enter your password to confirm',
    confirmButton: 'Delete my account',
    enterEmailConfirm: 'Please enter your email to confirm',
    incorrectEmail: 'Incorrect email. Please try again',
    incorrectPassword: 'Incorrect password. Please try again.',
    passwordRequired: 'Please enter your password to confirm',
    deleteSuccess: 'Account deleted successfully',
  },

  // ============================================
  // Errors - Error messages
  // ============================================
  errors: {
    generic: 'Something went wrong. Please try again.',
    network: 'Network error. Please check your internet connection.',
    notFound: 'The requested resource was not found.',
    unauthorized: 'You are not authorized to perform this action.',
    forbidden: 'Access forbidden.',
    serverError: 'Server error. Please try again later.',
    timeout: 'Request timed out. Please try again.',
    validation: 'Please check your input and try again.',
    permissionDenied: 'Permission denied.',
    unknownError: 'An unknown error occurred.',
    organizationsLoadFailed: 'Failed to load organizations. Please try again.',
    rateLimit: {
      title: 'Too Many Requests',
      message: 'You have made too many requests. Please wait a moment and try again.',
      loginMessage: 'Too many login attempts. Please wait 15 minutes before trying again.',
      forgotPasswordMessage:
        'Too many password reset requests. Please wait an hour before trying again.',
      deleteAccountMessage:
        'Too many account deletion attempts. Please wait an hour before trying again.',
      accountLockedMessage: 'Too many failed login attempts. Please try again later.',
    },
  },

  // ============================================
  // Alerts - Success/error alerts for operations
  // ============================================
  alerts: {
    eventCreated: 'Event created successfully!',
    eventUpdated: 'Event updated successfully!',
    eventDeleted: '"{{name}}" deleted successfully',
    eventDeleteError: 'Failed to delete event. Please try again.',
    templateCreated: 'Template created successfully!',
    templateDeleted: 'Template deleted successfully',
    templateDeleteError: 'Failed to delete template. Please try again.',
    settingsSaved: 'Settings saved successfully',
    settingsSaveError: 'Failed to save settings. Please try again.',
    networkError: 'Network error. Please check your connection and try again.',
    unknownError: 'An unexpected error occurred. Please try again.',
    fakeEventCreated: 'Fake event created successfully!',
    feedbackFormError: 'Cannot open feedback form',
    feedbackFormOpenError: 'Failed to open feedback form',
  },

  // ============================================
  // Calendar - Calendar integration
  // ============================================
  calendar: {
    permissionsNotGranted: 'Calendar Permissions Required',
    permissionsMessage:
      'ProtestBase needs access to your calendar to add events. Please grant calendar permissions in your device settings.',
    addSuccess: 'Event added to your calendar successfully',
    addError: 'Failed to add event to calendar. Please try again.',
    openError: 'Unable to open calendar. Please try again.',
    eventSaved: 'Event saved successfully!',
  },

  // ============================================
  // Help - Help needed section
  // ============================================
  help: {
    title: 'Help Needed',
    subtitle: 'The organizer is looking for volunteers to help with this event',
    volunteerNeeded: 'Volunteers Needed',
    whatsNeeded: "What's Needed",
    noDetails: 'No additional details provided. Please contact the organizer for more information.',
    gotIt: 'Got It',
  },

  // ============================================
  // Notifications - Saved-event day-of reminders
  // ============================================
  notifications: {
    channelName: 'Saved events',
    actions: {
      directions: 'Directions',
      remind1h: 'Remind me 1 hr before',
      viewEvent: 'View event',
      viewAgenda: 'View my agenda for today',
      remindEach1h: 'Remind me 1 hr before each',
    },
    dayOf: {
      title: "It's today",
      digestTitle: '{{count}} protests today',
      body: '{{name}} · {{time}} · {{place}}.',
      bodyNoPlace: '{{name}} · {{time}}.',
      digestItem: '{{name}} at {{time}}',
      more: {
        one: '· and {{count}} more',
        other: '· and {{count}} more',
      },
    },
    remind1h: {
      title: 'In 1 hour',
      body: '{{name}} starts in 1 hour · {{place}}.',
      bodyNoPlace: '{{name}} starts in 1 hour.',
    },
    permissionNotice: 'Enable notifications to be reminded on the day',
  },

  // ============================================
  // Search - Search functionality
  // ============================================
  search: {
    placeholder: 'Search events...',
    noResults: 'No results found',
    recentSearches: 'Recent Searches',
    clearRecent: 'Clear Recent',
  },

  // ============================================
  // Session - Session management
  // ============================================
  session: {
    expired: 'Session Expired',
    expiredMessage: 'Your session has expired. Please sign in again to continue.',
    signInAgain: 'Sign In Again',
    unreachable: 'Signed Out',
    unreachableMessage:
      "ProtestBase couldn't be reached to keep you signed in. Your drafts and saved events are still on this phone. Sign in again when you're back online.",
    securityAlert: 'Security Alert',
    securityAlertMessage: 'Your session was terminated for security reasons. Please sign in again.',
    signedInElsewhere: 'Signed In on Another Device',
    signedInElsewhereMessage:
      'Your account was signed in on another device. For security, only one active session is allowed at a time.',
    accountDisabled: 'Account Disabled',
    accountDisabledMessage:
      "This account has been disabled, so you've been signed out. You can keep using ProtestBase as a guest. If you think this is a mistake, contact ProtestBase.",
  },

  // ============================================
  // About - About ProtestBase
  // ============================================
  about: {
    thankYou: 'Thank you for downloading ProtestBase, the protest calendar!',
    appDescription: 'ProtestBase is a calendar app designed to help:',
    helpActivists: 'Activists find protests, strikes and workshops easily and securely.',
    helpOrganizations: 'Organisations keep their activists up to date with the latest event info.',
    howToJoin: 'How do I join as an organisation?',
    howToJoinDescription: 'If you are part of an organisation, you can fill in the',
    onboardingForm: 'onboarding form',
    howToJoinDescriptionContinued:
      'and we will contact you to start the onboarding process. We will need to verify that you have permission from the organisation to create a ProtestBase account. Once your account is approved, you can freely add events to the ProtestBase calendar.',
    feedbackMatters: 'Your Feedback Matters',
    feedbackDescriptionStart:
      'We would love to hear from you! If you have ideas, suggestions, or spot any issues, please use',
    feedbackForm: 'our feedback form.',
    feedbackDescriptionEnd: 'Your input will help shape the future of ProtestBase.',
    privacyPriority: 'Your Privacy is Our Priority',
    privacyOrganizations:
      'For Organisations: We only keep your account info and event data. We do not share your data with third parties, and we never will.',
    privacyUsers:
      'For Users: We are not collecting any personal data from users who do not log in. Any data you save (like your protest calendar) is stored locally on your phone and belongs to you.',
    aboutCreators: 'About the creators',
    creatorsDescription:
      "ProtestBase was founded by two activists based in Brussels who believe in the power of collective action. Even if we're all protesting for different things, our struggles are all connected and by empowering each other, we can change the world.",
    joinUs: 'Join Us in Building a Better ProtestBase',
    joinUsDescription:
      "Together, we can create a tool that supports protest, fosters community, and upholds our democratic rights and values. Thank you for being part of the ProtestBase community. Let's make collective action more accessible and impactful!",
  },

  // ============================================
  // Report - Report event functionality
  // ============================================
  report: {
    title: 'Report Event',
    description:
      "Please describe why you're reporting this event. We review all reports carefully to maintain a safe and respectful community.",
    placeholder: 'Describe the issue...',
    submitButton: 'Submit Report',
    success: "Thank you for your report. We'll review it as soon as possible.",
    underConstruction: 'This feature is currently under construction. Please check back later.',
  },

  // ============================================
  // Version - App version management
  // ============================================
  integrity: {
    blocked: {
      title: "ProtestBase can't open right now",
      message:
        'A tool that can read or change how apps run is active on this phone, such as a debugger or a hooking framework. To protect your account, ProtestBase stays closed while it runs. Close that tool, then try again.',
    },
    rooted: {
      androidTitle: 'This phone is rooted',
      iosTitle: 'This iPhone is jailbroken',
      androidMessage:
        'Apps with root access can read what ProtestBase keeps on this phone, including your sign in. You can keep using ProtestBase, but only on a phone you trust.',
      iosMessage:
        'Apps on a jailbroken iPhone can read what ProtestBase keeps on it, including your sign in. You can keep using ProtestBase, but only on a phone you trust.',
      dismissButton: 'Got it',
    },
  },

  version: {
    updateRequired: {
      title: 'Update Required',
      message:
        'A new version of ProtestBase is available. Please update to continue using the app.',
      button: 'Update Now',
    },
    updatePrompt: {
      title: 'Update Available',
      message: 'A new version of ProtestBase is available with improvements and new features.',
      updateButton: 'Update',
      laterButton: 'Later',
    },
    maintenance: {
      title: 'Under Maintenance',
      titlePrefix: "We'll be ",
      titleHighlight: 'right back',
      message:
        "ProtestBase is temporarily unavailable because we're improving the security of our data and services. Hang tight, we'll be back before you can finish your protest sign.",
      badge: 'Back soon',
    },
    connectionError: {
      title: 'Connection Problem',
      message:
        "We couldn't reach the ProtestBase servers. Please check your internet connection and try again.",
      button: 'Try Again',
      badge: 'Check your connection',
    },
  },

  // ============================================
  // Form - Form validation & messages
  // ============================================
  form: {
    required: 'This field is required',
    optional: 'Optional',
    invalidFormat: 'Invalid format',
    tooShort: 'This field is too short',
    tooLong: 'This field is too long',
    selectOption: 'Please select an option',
  },

  // ============================================
  // Become Organizer - Organizer application
  // ============================================
  becomeOrganizer: {
    title: 'Become an Organizer',
    descriptionStart: 'Want to organize and promote your own events? Fill out our',
    applicationForm: 'application form',
    descriptionEnd: 'to get started.',
    createEventRequirement: 'You need to be part of an organization to create events.',
  },

  // ============================================
  // Terms and Conditions
  // ============================================
  termsAndConditions: {
    title: 'Terms and Conditions for ProtestBase',
    lastUpdated: 'Last Updated: 8 November 2026',

    // Introduction
    intro1:
      'Welcome to ProtestBase! We\'re thrilled to have you here. These Terms and Conditions ("Terms") govern your use of ProtestBase, a protest calendar app. The app is designed to make it easy for you to find protests and the organisations that organise them. By using the App, you agree to these Terms. If you don\'t agree, please refrain from using the App.',
    intro2:
      "Our mission is to support peaceful protest and collective action, and we're committed to creating a safe, welcoming, and cheerful space for everyone. Let's dive in!",

    // Section 1: Acceptance of Terms
    section1Title: '1. Acceptance of Terms',
    section1Intro: 'By using ProtestBase, you confirm that you meet the following requirements:',
    section1Bullet1:
      'If you are under the age of 16, you have reviewed these Terms with a parent or guardian and obtained their consent.',
    section1Bullet2:
      'If you are creating an account as an organisation, you are at least 18 years old & have the legal authority and permission to represent your organisation.',

    // Section 2: Your Rights as an EU Citizen
    section2Title: '2. Your Rights as an EU Citizen',
    section2Intro:
      'At ProtestBase, we stand firmly behind the democratic right to protest. As an EU citizen, you are protected by the following rights under the EU Charter of Fundamental Rights:',
    section2Article11Title: 'Article 11: Freedom of Expression and Information',
    section2Article11Text:
      'Everyone has the right to freedom of expression. This includes the freedom to hold opinions and to receive and impart information and ideas without interference by public authority and regardless of frontiers.',
    section2Article12Title: 'Article 12: Freedom of Assembly and Association',
    section2Article12Text:
      'Everyone has the right to freedom of peaceful assembly and association at all levels, particularly in political, trade union, and civic matters. This includes the right to form and join trade unions for the protection of interests.',
    section2Conclusion:
      'ProtestBase is designed to support these rights by helping users find and participate in peaceful protests. We believe in the power of collective action and strive to make protest accessible to all.',

    // Section 3: For Users (Without an Account)
    section3Title: '3. For Users (Without an Account)',
    section3Intro:
      "If you're using ProtestBase as a guest (without logging in), here's what you need to know:",
    section3_1Title: '3.1. Data Privacy',
    section3_1Bullet1:
      "We respect your privacy. You don't need an account, and we don't ask for your name, email address or location to browse events.",
    section3_1Bullet2:
      'The protests you save, like or follow are stored on your device. Our Privacy Policy explains exactly what reaches our servers and why.',
    privacyPolicyLink: 'Read our Privacy Policy',
    section3_2Title: '3.2. Reporting Events or Organisations',
    section3_2Bullet1:
      'If you come across an event or organisation that violates local laws or organises unsafe events, you can report it to us by email at:',
    section3_2Bullet2:
      'We will review all reports and take appropriate action, which may include removing the event or organisation from the App.',
    section3_3Title: '3.3. Your Responsibility',
    section3_3Bullet1:
      'While we strive to provide accurate and current information, ProtestBase cannot guarantee the safety or legality of any event listed on the App.',
    section3_3Bullet2:
      'It is your responsibility to ensure that your participation in any protest is lawful and safe for yourself and those around you.',

    // Section 4: For Organisations (With an Account)
    section4Title: '4. For Organisations (With an Account)',
    section4Intro:
      "If you're an organisation using ProtestBase to promote your events, here's what applies to you:",
    section4_1Title: '4.1. Account Registration',
    section4_1Bullet1: 'To post events on ProtestBase, you must apply for an account.',
    section4_1Bullet2:
      'You must be at least 18 years old or have the legal authority to represent your organisation.',
    section4_1Bullet3:
      'We may request additional information to verify that your organisation is legitimate.',
    section4_2Title: '4.2. Data Privacy for Organisations',
    section4_2Bullet1:
      'To check that your organisation is legitimate, we need some information about you and your organisation. Our Privacy Policy explains what we keep, for how long, and how to delete your account.',
    section4_2Bullet2:
      'By creating an account, you agree to provide accurate and current information about your organisation.',
    section4_3Title: '4.3. Responsibility for Content',
    section4_3Bullet1:
      'You are solely responsible for the content you post on ProtestBase, including event details, descriptions, and any linked materials.',
    section4_3Bullet2: 'You agree not to post content that:',
    section4_3Nested1: 'Violates local laws or promotes violence.',
    section4_3Nested2: 'Is false, misleading, or harmful.',
    section4_3Nested3: 'Infringes on the rights of others.',
    section4_3Bullet3:
      'This includes the promotion of racism, zionism, supremacy, sectarianism, neoliberalism, colonialism, imperialism or cults. ProtestBase wants to unite the people around societal issues, not divide them.',
    section4_4Title: '4.4. Ensuring Safety',
    section4_4Bullet1:
      'As an organiser, you have a duty to ensure the safety of protesters at your events.',
    section4_4Bullet2: 'This includes:',
    section4_4Nested1:
      "Providing clear information about the event's purpose, location, and safety measures.",
    section4_4Nested2: 'Complying with all applicable laws and regulations.',
    section4_4Nested3: 'Taking steps to minimise risks and ensure a peaceful environment.',

    // Section 5: Disclaimer of Responsibility
    section5Title: '5. Disclaimer of Responsibility',
    section5Intro:
      'ProtestBase is a platform for discovering and promoting protests, but we cannot be held responsible for:',
    section5Bullet1: 'The actions of individuals or organisations using the App.',
    section5Bullet2:
      'Any harm, injury, or legal issues that arise from participating in or organising a protest.',
    section5Bullet3: 'The accuracy or legality of events listed on the App.',
    section5Conclusion: 'By using ProtestBase, you acknowledge and accept these limitations.',

    // Section 6: Safety First
    section6Title: '6. Safety First',
    section6Intro:
      'We care deeply about the safety of protesters. While we cannot control what happens at events, we encourage organisers and participants to:',
    section6Bullet1: 'Prioritise peaceful and lawful protest.',
    section6Bullet2: 'Follow local laws and regulations.',
    section6Bullet3: 'Look out for one another and act responsibly.',

    // Section 7: Changes to These Terms
    section7Title: '7. Changes to These Terms',
    section7Text:
      "We may update these Terms from time to time. If we make significant changes, we'll notify you through the App or via email. Your continued use of ProtestBase after the changes take effect means you accept the updated Terms.",

    // Section 8: Governing Law
    section8Title: '8. Governing Law',
    section8Text:
      'These Terms are governed by the laws of the European Union and Belgium. Any disputes arising under these Terms shall be resolved in the courts of Belgium.',

    // Section 9: Contact Us
    section9Title: '9. Contact Us',
    section9Intro: 'If you have any questions or need support, please reach out to us at:',

    // Conclusion
    conclusion:
      'Thank you for using ProtestBase! Together, we can make collective action more accessible, peaceful, and impactful.',
  },

  // ============================================
  // Not Found - 404 screen
  // ============================================
  notFound: {
    headerTitle: 'Oops!',
    title: "This screen doesn't exist.",
    goHome: 'Go to home screen!',
  },

  // ============================================
  // Draft - Event draft management
  // ============================================
  draft: {
    replaceTitle: 'Replace your unfinished event?',
    replaceMessage: 'You have an unfinished event on this phone. Starting a new one removes it.',
    replaceConfirm: 'Start new',
    photosMissingTitle: 'Some photos are gone',
    photosMissingMessage: 'Your phone cleared some photos from this event. Add them again.',
    checkingDraft: 'Checking for saved draft...',
    resumeTitle: 'Resume Draft?',
    resumeMessage:
      'You have an unsaved event draft. Would you like to continue where you left off?',
    resumeDraft: 'Resume Draft',
    startFresh: 'Start Fresh',
    closeTitle: 'Unsaved Changes',
    closeMessage: 'You have unsaved changes. What would you like to do?',
    discard: 'Discard',
    saveDraft: 'Keep and close',
    keepEditing: 'Keep editing',
    saveWarningTitle: 'Autosave Issue',
    saveWarningMessage:
      'Your draft could not be saved automatically. Your changes may be lost if you leave this screen. Please try saving manually or check your device storage.',
  },

  // ============================================
  // Drafts - Backend draft events (save-now-publish-later).
  // NOTE: distinct from the `draft` namespace above, which is the local
  // form-autosave / resume feature.
  // ============================================
  drafts: {
    editTitle: 'Edit draft',
    saveAsDraft: 'Save as draft',
    savedConfirmation: 'Draft saved.',
    save: 'Save draft',
    publish: 'Publish',
    published: 'Event published.',
    publishIssuesTitle: 'Not ready to publish',
    issueDescription: 'Add a description.',
    issueCategory: 'Choose at least one category.',
    issueLocation: 'Add a location (city or street address).',
    issueStartTime: 'Set a start date and time in the future.',
    issueIncomplete: 'Some required information is missing.',
    delete: 'Delete draft',
    deleted: 'Draft deleted.',
    deleteConfirmTitle: 'Delete draft?',
    deleteConfirmMessage: 'This draft will be permanently deleted. This action cannot be undone.',

    // Drafts list redesign (June 2026)
    draftCount: {
      one: '{{count}} draft',
      other: '{{count}} drafts',
    },
    onlyVisibleToYou: 'only visible to you',
    untitled: 'Untitled draft',
    editedJustNow: 'Edited just now',
    editedMinutesAgo: 'Edited {{count}} min ago',
    editedHoursAgo: 'Edited {{count}} h ago',
    editedYesterday: 'Edited yesterday',
    editedDaysAgo: 'Edited {{count}} days ago',
    editedWeeksAgo: {
      one: 'Edited {{count}} week ago',
      other: 'Edited {{count}} weeks ago',
    },
    readyToPublish: 'Ready to publish',
    missingFields: 'Missing: {{fields}}',
    fieldDescription: 'description',
    fieldCategory: 'category',
    fieldLocation: 'location',
    fieldDate: 'date',
    pastDateWarning: 'Date has passed. Pick a new date to publish',
    continueEditing: 'Continue editing',
    sortHint: 'Drafts are sorted by last edited. Swipe a card to delete.',
    emptyTitle: 'No drafts',
    emptyHelp: 'Start creating an event and save it as a draft to finish later.',

    // Server-side filters + draft origin (Aug 2026)
    searchPlaceholder: 'Search {{count}} drafts',
    sourceManual: 'Manual',
    sourceAutomation: 'Automation',
    badgeNew: 'New',
    filteredCount: {
      one: '{{count}} matching draft',
      other: '{{count}} matching drafts',
    },
    noResultsTitle: 'No matching drafts',
    noResultsHelp: 'Try a different search, or clear the filters to see every draft.',
    clearFilters: 'Clear filters',
    alreadyPublished: 'Already published somewhere else',

    // Drafts list redesign (Aug 2026)
    filterAll: 'All {{count}}',
    filterReady: 'Ready {{count}}',
    filterPastDate: 'Past date {{count}}',
    filterNeedsWork: 'Needs work {{count}}',
    sortLabel: 'Sort',
    sortLastEdited: 'Last edited',
    sortDate: 'Date',
    sortConfidence: 'Confidence',
    sourceLabel: 'Source',
    pastDateShort: 'Date has passed, needs a new date',
    confidenceLabel: '{{score}}% confidence',
    batchReady: '{{count}} ready to publish',
    batchSubtitle: 'Reviewed and complete',
    batchPublishAll: 'Publish all',
    batchPastDated: '{{count}} with a past date',
    batchPastSubtitle: 'Cannot be published as they are',
    batchRemovePast: 'Remove',
    batchDeleteConfirmTitle: 'Delete {{count}} drafts with a past date?',
    batchDeleteConfirmMessage:
      'This permanently deletes every draft dated in the past, across your whole list, not just the ones on screen. It cannot be undone.',
    batchDeleteConfirmCta: 'Delete permanently',
    batchDeleteResult: 'Deleted {{deleted}} of {{total}}.',
    batchDeleteNone: 'No drafts with a past date left to delete.',
    batchCappedNotice: 'Deleting the first {{count}}. Run it again for the rest.',
    batchConfirmTitle: 'Publish {{count}} drafts?',
    batchConfirmMessage: 'These drafts are complete and dated in the future. They go public now.',
    batchResult: 'Published {{published}} of {{total}}.',
    batchStoppedRateLimit: 'Stopped early: too many requests. The rest are unchanged.',
    batchStoppedBackground: 'Stopped when the app went to the background. The rest are unchanged.',
    swipeHint: 'Swipe a row for publish and delete',
    accessibilityPublish: 'Publish draft',
    accessibilityRowHint: 'Opens the editor. Actions: publish, delete.',
    accessibilityRowHintNotReady: 'Opens the editor. Action: delete.',

    // Triage mode
    triageTitle: 'TRIAGE QUEUE',
    triageHeadline: '{{count}} drafts need a decision',
    triageHelper: '{{past}} have a date in the past. {{ready}} are ready to go out.',
    triageStart: 'Start triage',
    triagePublishReady: 'Publish {{count}}',
    triageSkipHint: 'swipe up to skip',
    triageOpenEditor: 'Open full editor',
    triageCorroborated: 'What the crawler corroborated',
    triageChecksRan: '{{ran}} of {{total}} ran',
    triageNotScored: 'You created this draft, so it has no confidence score',
    triageDatePassed: '{{date}} has passed',
    triagePickDate: 'Pick…',
    triageCappedByDate: 'The date could not be found on the source page.',
    triageReadFullDescription: 'Read full description',
    triageRelativeHint: 'in {{count}} days',
    checkFound: 'found',
    checkPartly: 'partly',
    checkNotFound: 'not found',
    checkNotChecked: 'not checked',
    fieldStartDate: 'Date',
    fieldStartTime: 'Time',
    fieldTitle: 'Title',
    fieldCity: 'City',
    deletedToast: 'Deleted “{{title}}”',
    deletedToastHelper: 'Removed from your drafts',
    undo: 'Undo',
    queueClearedTitle: 'Queue cleared',
    queueClearedHelper: 'Every draft in the queue has a decision.',
    summaryPublished: 'Published',
    summaryRescheduled: 'Rescheduled, then published',
    summaryDeleted: 'Deleted',
    summarySkipped: 'Skipped for later',
    backToDrafts: 'Back to drafts',
    reviewSkipped: 'Review the {{count}} I skipped',
    queueRemaining: '{{count}} drafts left in your list.',
  },

  // ============================================
  // Duplicates - backend duplicate-event guard (409 DUPLICATE_EVENT)
  // ============================================
  duplicates: {
    createTitle: 'This looks like an existing event',
    publishTitle: 'This draft looks like an existing event',
    createIntro: {
      one: 'One event already on ProtestBase looks like the one you are creating.',
      other: '{{count}} events already on ProtestBase look like the one you are creating.',
    },
    publishIntro: {
      one: 'One event already on ProtestBase looks like this draft.',
      other: '{{count}} events already on ProtestBase look like this draft.',
    },
    relationshipOwn: 'You already created this event.',
    relationshipCoOrganized: 'You already help organize this event.',
    relationshipOtherOrg:
      'Already listed by another organization. Ask them to add you as an organizer, or list yours separately.',
    open: 'Open',
    view: 'View',
    createAnyway: 'Create anyway',
    publishAnyway: 'Publish anyway',
    notOverridable:
      'This one cannot go through as it is. Open the existing event, or change yours and try again.',
    warningNote: 'Heads up: this looks similar to “{{title}}”.',
    warningNoteMany: {
      one: 'Heads up: this looks similar to “{{title}}” and {{count}} other event.',
      other: 'Heads up: this looks similar to “{{title}}” and {{count}} other events.',
    },
    yourDate: 'Your date: {{date}}',
    clashingDates: 'Dates that clash: {{dates}}',
    accessibilityOpen: 'Open “{{title}}”',
  },

  // ============================================
  // Series - recurring events
  // ============================================
  series: {
    repeat: {
      label: 'Repeat',
      once: 'Once',
      weekly: 'Weekly',
      everyTwoWeeks: 'Every 2 weeks',
      monthly: 'Monthly',
      weekday: 'Day',
      weekOfMonth: 'Which one of the month',
      startTime: 'Start time',
      endTime: 'End time',
      pickTime: 'Pick a time',
      timeHint: 'Brussels time. An end time earlier than the start time ends the next day.',
      startsOn: 'Starting',
      startsOnHint: 'The first date is the first matching day from this date on.',
      ends: 'Ends',
      endsAfter: 'After a number of times',
      endsOn: 'On a date',
      countLabel: 'Number of times',
      countPlaceholder: '2 to 31',
      untilLabel: 'Last date',
      pickDate: 'Pick a date',
      capHint: 'A series runs for at most 3 months after its first date.',
      errors: {
        startLocal: 'Pick a start time.',
        endLocal: 'The end time cannot be the same as the start time.',
        startsOn: 'The start date cannot be in the past.',
        until: 'Pick an end date on or after the start date.',
        count: 'Enter a number from 2 to 31.',
      },
    },
    rule: {
      weekly: 'Every {{weekday}}',
      everyTwoWeeks: 'Every other {{weekday}}',
      monthly: 'Every {{ordinal}} {{weekday}} of the month',
      until: 'until {{date}}',
    },
    weekdays: {
      monday: 'Monday',
      tuesday: 'Tuesday',
      wednesday: 'Wednesday',
      thursday: 'Thursday',
      friday: 'Friday',
      saturday: 'Saturday',
      sunday: 'Sunday',
    },
    weekdaysShort: {
      monday: 'Mon',
      tuesday: 'Tue',
      wednesday: 'Wed',
      thursday: 'Thu',
      friday: 'Fri',
      saturday: 'Sat',
      sunday: 'Sun',
    },
    ordinals: {
      first: '1st',
      second: '2nd',
      third: '3rd',
      fourth: '4th',
      last: 'last',
    },
    preview: {
      heading: 'Dates',
      loading: 'Working out the dates…',
      creates: {
        one: 'This creates 1 event:',
        other: 'This creates {{count}} events:',
      },
      upTo: 'Up to {{count}} events, the last one on or before {{date}}.',
      unavailable: 'The dates cannot be shown right now. They will be checked when you save.',
    },
    badge: {
      weekly: 'Repeats weekly',
      everyTwoWeeks: 'Repeats every 2 weeks',
      monthly: 'Repeats monthly',
      count: {
        one: '1 event',
        other: '{{count}} events',
      },
      generic: 'Recurring event',
      seeAll: 'See all dates',
    },
    scope: {
      only: 'Only this event',
      following: 'This and all following events',
    },
    edit: {
      partOfSeries: 'This event is one date of a recurring series.',
      onlyNote:
        'Saving for this date only? A later edit of “this and all following events” will overwrite it.',
      allNote:
        'Your changes apply to every upcoming date of this series. Their dates stay as scheduled; only the times can change.',
      scopeTitle: 'Apply your changes to',
      followingNote:
        'Every later date is overwritten with this form, even one edited on its own. The dates stay as scheduled; only the times can change.',
      dateLocked:
        'You changed the date or made it last several days, which only works on this event: the schedule of a series cannot change.',
    },
    page: {
      heading: 'All dates',
      upcoming: 'Upcoming',
      past: 'Past',
      noUpcoming: 'No upcoming dates.',
      status: {
        draft: 'Draft',
        active: 'Published',
        cancelled: 'Cancelled',
        past: 'Past',
      },
      manageHeading: 'Manage this series',
      manageNote: 'These buttons act on every upcoming date. Past dates are never changed.',
      editAll: 'Edit all upcoming',
      cancelAll: 'Cancel all upcoming',
      deleteAll: 'Delete all upcoming',
      publishAll: 'Publish all',
      addDates: 'Add more dates',
      addDatesLabel: 'Number of dates to add',
      windowNote: 'This series can run until {{date}} at the latest.',
      notFound: 'This series does not exist any more.',
      loadError: 'The series could not be loaded. Check your connection and try again.',
    },
    dialogs: {
      cancelAllTitle: 'Cancel all upcoming dates?',
      cancelAllBody: {
        one: '1 date affected. Published dates will be cancelled and drafts deleted. This cannot be undone.',
        other:
          '{{count}} dates affected. Published dates will be cancelled and drafts deleted. This cannot be undone.',
      },
      deleteAllTitle: 'Delete all upcoming dates?',
      deleteAllBody: {
        one: '1 date affected. It will be deleted for good. Past dates stay.',
        other: '{{count}} dates affected. They will be deleted for good. Past dates stay.',
      },
      publishAllTitle: 'Publish all upcoming drafts?',
      publishAllBody: {
        one: '1 draft to publish. Past drafts stay drafts.',
        other: '{{count}} drafts to publish. Past drafts stay drafts.',
      },
      addDatesTitle: 'Add more dates',
      addDatesConfirm: 'Add dates',
      deleteScopeTitle: 'Delete which drafts?',
      deleteScopeBody: 'They will be deleted for good. This cannot be undone.',
      cancelFollowingHint: 'Every later date is cancelled too; upcoming drafts are deleted.',
      deleteFollowingLocked:
        'Some later dates are already published, so only this draft can be deleted here.',
    },
    messages: {
      created: {
        one: '1 event created.',
        other: '{{count}} events created.',
      },
      draftsCreated: {
        one: '1 draft saved.',
        other: '{{count}} drafts saved.',
      },
      updated: {
        one: '1 date updated.',
        other: '{{count}} dates updated.',
      },
      cancelled: {
        one: '1 date cancelled.',
        other: '{{count}} dates cancelled.',
      },
      deleted: {
        one: '1 date deleted.',
        other: '{{count}} dates deleted.',
      },
      published: {
        one: '1 date published.',
        other: '{{count}} dates published.',
      },
      datesAdded: {
        one: '1 date added.',
        other: '{{count}} dates added.',
      },
    },
    errors: {
      disabled: 'Recurring events are not available right now.',
      invalid: 'These repeat settings are not valid. Check the day, the times and the dates.',
      untilBeforeStart: 'The end date is before the first date of the series.',
      tooFew: 'A series needs at least 2 dates. Pick a later end date or more times.',
      tooMany: 'A series can have at most {{max}} dates, the last one on or before {{date}}.',
      lostRule: 'The repeat settings did not reach the server, so nothing was created. Try again.',
      notConfirmed: 'The server did not confirm the series. Check your events before trying again.',
      notFound: 'This series does not exist any more.',
      nothingUpcoming: 'There is no upcoming date left to change.',
      scheduleImmutable:
        'The schedule of a series cannot be changed. Cancel or delete the dates you want to drop, or create a new series.',
      ended: 'Every date of this series is cancelled or over. Create a new series instead.',
      invalidFromEvent: 'This date is no longer part of the series. Refresh and try again.',
      reasonTooLong: 'The reason is too long (1000 characters at most).',
      conflict: 'Someone else just added these dates. Refresh to see them.',
      notMember: 'Only members of the organization can change this series.',
      generic: 'Something went wrong. Please try again.',
    },
  },

  // ============================================
  // Share - Event sharing
  // ============================================
  share: {
    cta: 'Join this event on ProtestBase!',
    errorTitle: 'Error',
    eventNotFound: 'Event not found or incomplete data.',
    shareFailed: 'Failed to share event. Please try again.',
  },

  // ============================================
  // Privacy Center - Privacy transparency screen
  // ============================================
  privacyCenter: {
    // Header
    title: 'Your Privacy, Protected',
    subtitle: "For us, privacy is a right, not a feature. Here's how we protect yours.",

    // What we don't collect section
    notCollectedTitle: "What We Don't Collect",
    noIpAddresses: "IP addresses: we don't log your connection",
    noTrackingCookies: 'Tracking cookies: zero analytics, zero fingerprinting',
    noPersonalData: 'Personal data: no account needed',
    noBehavioralData: "Behavioral data: we don't know what you view or save",

    // What stays on device section
    onDeviceTitle: 'What Stays on Your Phone',
    onDeviceDescription:
      'When you save an event or set your preferences, that data stays on your phone. We never see it, store it, or sync it.',
    viewCounterNote: 'The view counter? Completely anonymous, no info about you.',

    // Where we operate section
    locationTitle: 'Where We Operate',
    locationDescription: 'Our servers are located in Europe and are fully GDPR compliant.',

    // Transparency section
    transparencyTitle: 'Transparency',
    transparencyDescription:
      'Our source code is publicly available so you can check everything yourself. Trust, but verify.',

    // For organizations section
    forOrgsTitle: 'For Organizations',
    forOrgsDescription:
      'Got an org account to manage events? We keep track of your logins (standard security). Everything above applies to users without accounts.',

    // Permissions section
    permissionsTitle: 'App Permissions',
    permissionsDescription: 'ProtestBase only asks for permissions when needed:',
    photoReadPermission: 'Photos (Read)',
    photoReadDescription: 'To add images to events you create',
    calendarPermission: 'Calendar',
    calendarDescription: 'To add events to your calendar',
    notificationsPermission: 'Notifications',
    notificationsDescription: "To remind you on the day of events you've saved",

    // Permission status labels
    statusGranted: 'Allowed',
    statusDenied: 'Denied',
    statusUndetermined: 'Not requested yet',
    openSettings: 'Open Settings',
    manageAllPermissions: 'Manage permissions in Settings',
  },

  // ============================================
  // Privacy Info Modal - Saved events privacy info
  // ============================================
  privacyInfo: {
    title: 'Your Privacy Matters',
    subtitle: "Here's how we protect your data when you save events",
    localTitle: 'Stored Locally Only',
    localBody:
      'All saved events are stored exclusively on your device. We never upload your saved events to our servers.',
    anonymousTitle: 'Completely Anonymous',
    anonymousBody:
      'We track the total number of saves for each event, but we never know who saved what. Your activity is 100% private.',
    noAccountTitle: 'No Account Required',
    noAccountBody:
      'Browse and save events without creating an account. Your data stays with you, always.',
    gotIt: 'Got It',
    closeAccessibility: 'Close privacy information',
  },

  // ============================================
  // Permissions - Pre-permission dialogs
  // ============================================
  permissions: {
    calendarPreTitle: 'Add to Calendar',
    calendarPreMessage:
      'ProtestBase needs calendar access to add this event. We cannot see your other calendar events.',
    photoSavePreTitle: 'Save Event Image',
    photoSavePreMessage: 'ProtestBase needs access to save this image to your photo library.',
    allowAccess: 'Allow Access',
    notNow: 'Not Now',
  },

  // ============================================
  // Weather - "Protest forecast" card on event detail
  // ============================================
  weather: {
    title: 'Protest forecast',
    mayChange: 'May still change',
    updatedHoursAgo: 'Updated {{count}} h ago',
    // Open-Meteo's CC BY 4.0 terms require a link wherever their data is shown.
    attribution: 'Based on Open-Meteo data',
    attributionLinkA11y: 'Open the Open-Meteo website',
    // Shown only when the forecast does not cover the whole event.
    windowFromNow: 'From now until {{time}}',
    windowForDay: 'Forecast for {{day}}',
    metrics: {
      temp: '{{min}}–{{max}} °C',
      tempSingle: '{{value}} °C',
      tempBelowZero: '{{min}} to {{max}} °C',
      feels: 'feels {{min}}–{{max}}°',
      feelsSingle: 'feels {{value}}°',
      feelsBelowZero: 'feels {{min}} to {{max}}°',
      rain: 'rain {{value}}%',
      gusts: 'gusts {{value}} km/h',
    },
    conditions: {
      clear: 'Clear',
      clearNight: 'Clear night',
      cloudy: 'Cloudy',
      fog: 'Fog',
      drizzle: 'Drizzle',
      rain: 'Rain',
      snow: 'Snow',
      thunder: 'Thunderstorms',
      unknown: 'Forecast',
    },
    // Never discourage attending or imply safety. Keys ending in _N are
    // alternative wordings of one situation; the card shows one per event.
    tips: {
      thunder: "Thunderstorms possible. Keep an eye on the organizers' updates.",
      thunder_rain_1: 'Thunder and rain: bring a rain jacket or poncho.',
      thunder_rain_2: 'Thunder and rain: take shelter in time if needed.',
      heat_1: 'Hot: bring at least one water bottle.',
      heat_2: 'Hot: keep your head covered.',
      heat_3: 'Hot: wear light linen or cotton clothes.',
      freezing_1: 'Very cold: wear thermal underwear.',
      freezing_2: 'Very cold: bring a scarf and gloves.',
      freezing_3: 'Very cold: nothing can stop you!',
      freezing_4: 'Very cold: bring a thermos!',
      wind_strong: 'Strong gusts: big banners turn into sails. Secure them or go small.',
      cold_rain_1: "Cold and rainy: don't let it get you down. Marching warms you up.",
      cold_rain_2: 'Cold and rainy: nothing stops you! Take to the streets!',
      cold_rain_3: 'Cold and rainy: wear thick socks and waterproof shoes.',
      cold_rain_4: "Cold and rainy: don't forget your thermos.",
      cold_rain_5: 'Cold and rainy: wear a thick rain jacket.',
      cold_rain_6: 'Cold and rainy: put on rain trousers!',
      cold_rain_7: 'Cold and rainy: a keffiyeh can protect you from light rain.',
      cold_rain_8: 'Cold and rainy: an umbrella makes you friends fast.',
      wind_rain: 'Windy and rainy: bring a rain jacket or poncho.',
      sun_rain_1: 'Sun and rain: come ready for anything!',
      sun_rain_2: 'Sun and rain: water bottle + rain jacket + sunglasses.',
      rain_1: "Rain: at least it's good for the plants.",
      rain_2: 'Rain: bring a rain jacket or poncho.',
      rain_3: 'Rain: wear waterproof shoes.',
      showers: 'Might drizzle: pack a light rain jacket, just in case.',
      uv_high: 'Strong sun: suncream on. The only thing that should burn is your passion.',
      sunny_warm_1: "Sunny and warm: don't forget your water bottle. Chanting is thirsty work.",
      sunny_warm_2: 'Sunny and warm: a keffiyeh can shield you from the sun.',
      sunny_warm_3: 'Sunny and warm: bring your sunglasses.',
      sunny_warm_4: "Sunny and warm: don't get sunburnt!",
      warm: 'Warm: bring a water bottle. Chanting is thirsty work.',
      wind_1: "Windy: don't get blown away!",
      wind_2: 'Windy: hold on tight to your banner.',
      wind_3: 'Windy: nothing can knock you off your feet.',
      cold_1: "Cold: don't let it get you down. Marching warms you up.",
      cold_2: 'Cold: wear a thick coat.',
      cold_3: 'Cold: a thermos can come in handy.',
      dark: 'It gets dark at {{time}}. Something reflective or a small light helps.',
      sunny_1: 'Perfect protest weather: no excuses not to come!',
      sunny_2: 'Perfect protest weather: bring your sunglasses.',
      sunny_3: "Perfect protest weather: don't get sunburnt!",
      perfect: 'Perfect protest weather: no excuses not to come!',
    },
  },
  a11y: {
    required: 'required',
    tabPosition: '{{title}}, tab, {{position}} of {{count}}',
    expandField: 'Make this field taller',
    collapseField: 'Make this field shorter',
    hints: {
      useRecoveryCode: 'Asks for one of your recovery codes instead of the code from your app',
      useAuthenticatorCode: 'Asks for the code from your authenticator app instead',
      backToSignIn: 'Returns to the email and password step',
      usePasskey: "Opens your phone's prompt to confirm with your passkey",
      signInWithPasskey: "Opens your phone's prompt to sign in with your passkey",
      addAuthenticator: 'Starts adding an authenticator app',
      addPasskey: 'Starts adding a passkey on this phone',
      removeMethod: 'Removes this way to sign in after you confirm',
      newRecoveryCodes: 'Creates new recovery codes after you confirm',
      cancelSetup: 'Stops the setup and goes back',
      enrollWithPasskey: "Opens your phone's prompt to create a passkey",
      enrollWithAuthenticator: 'Sets up an authenticator app instead of a passkey',
      backupOfferLater: 'Skips this and finishes signing in',
      openAuthenticator: 'Opens an authenticator app on this phone to add your account',
      shareRecoveryCodes: 'Opens the share sheet with your recovery codes',
      copyKey: 'Copies the setup key so you can paste it into your authenticator app',
      toggleQrCode: 'Shows or hides a QR code to scan with an authenticator app on another device',
      copyRecoveryCodes: 'Copies your recovery codes so you can paste them somewhere safe',
      cancelCodeStep: 'Returns to the password step',
      goBack: 'Returns to the previous screen',
      closeScreen: 'Closes this screen',
      ownerCoOrganizerYes: 'Lists {{name}} among the organizers of this event',
      ownerCoOrganizerNo: 'Leaves {{name}} out of the organizers shown on this event',
      closeDialog: 'Closes this dialog',
      retryDeviceCheck: 'Checks this phone again and opens ProtestBase if nothing is found',
      closeMenu: 'Closes the menu',
      openEvent: 'Opens the event details',
      openFilters: 'Opens the filters',
      toggleSave: 'Adds this event to your saved events, or removes it',
      toggleLike: 'Adds your like, or removes it',
      shareEvent: 'Opens the share options',
      viewImage: 'Opens the image full screen',
      removeFilter: 'Removes this filter',
      removeSelection: 'Removes this selection',
      openOrganizer: 'Opens the organizer profile',
      manageEvent: 'Opens the actions for this event',
      openSettings: 'Opens the app settings on your device',
      openExternalLink: 'Opens the link outside the app',
      openPrivacyPolicy: 'Opens the privacy policy in a browser',
      sendEmail: 'Opens your email app to write to us',
      zoomInMap: 'Zooms in on the map',
      zoomOutMap: 'Zooms out on the map',
      selectOnMap: 'Selects this event on the map',
      applyMapFilter: 'Filters the events shown on the map',
      showHomeArea: 'Filters the list to your area',
      resetPassword: 'Opens the password reset',
      togglePassword: 'Shows or hides the password',
      openAccount: 'Opens your account',
      openAccountInfo: 'Opens your account information',
      openTwoStep: 'Opens your two step verification settings',
      openDeleteAccount: 'Opens the page to delete your account',
      deleteDraft: 'Deletes this draft',
      undoDelete: 'Cancels the deletion of this draft',
      skipDraft: 'Leaves this draft for later',
      publishDraft: 'Publishes this draft',
      publishReady: 'Publishes the drafts that are ready',
      removePastDrafts: 'Deletes the drafts whose date has passed',
      backToDrafts: 'Returns to your drafts',
      startTriage: 'Starts going through your drafts one by one',
      openEditor: 'Opens this draft in the full editor',
      pickDate: 'Opens the date picker',
      openRepeat: 'Opens how often the event repeats',
      deleteTemplate: 'Deletes this template',
      pickDay: 'Uses this day for the event',
      openWhen: 'Opens the date and time',
      openWhere: 'Opens the place',
      openPhotos: 'Opens the photos',
      resumeDraft: 'Opens your unfinished event',
      pickTime: 'Opens the time picker',
      resizeField: 'Changes how much of the text is shown',
      jumpToField: 'Moves to this field',
      setDate: 'Uses this date for the draft',
      clearField: 'Clears this field',
      useAddress: 'Fills in this address',
      changePostal: 'Lets you choose another postal code',
      selectOption: 'Selects or deselects this option',
      searchAsYouType: 'The results update as you type',
      openMonthPicker: 'Opens the month and year picker',
      goToToday: 'Returns to today',
      goToNextEvent: 'Goes to the next day with events',
      previousMonth: 'Shows the previous month',
      nextMonth: 'Shows the next month',
      previousYear: 'Shows the previous year',
      nextYear: 'Shows the next year',
      selectMonth: 'Shows this month',
      selectDay: 'Shows the events of this day',
      removeImage: 'Removes this image',
      moveImage: 'Changes the order of the images',
      switchView: 'Switches to this view',
      resetFilters: 'Clears all filters',
      openTemplateMenu: 'Opens the actions for this template',
      createTemplate: 'Starts a new template',
      applyTemplateAction: 'Applies this action to the template',
      addLocation: 'Opens the editor to add the location',
      repeatOnDay: 'Repeats the event on this day',
      createEvent: 'Starts a new event',
    },
  },
};

// Export as default and named export
export default en;
export { en };
