if (typeof jest === 'undefined') {
  require('react-native-url-polyfill/auto');
}

const APP_LINK_SCHEMES = ['protest-base', 'protest-base-prev', 'protest-base-dev', 'protestbase'];
const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:/i;

export function isValidEventId(eventId: string): boolean {
  if (!eventId) {
    return false;
  }

  const uuidPattern =
    /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
  if (uuidPattern.test(eventId)) {
    return true;
  }

  const hexPattern = /^[0-9a-fA-F]{20}$/;
  return hexPattern.test(eventId);
}

export function validateEventDeepLink(path: string): string | null {
  if (!path || typeof path !== 'string') {
    return null;
  }

  const trimmed = path.trim();
  let start = 0;
  let end = trimmed.length;
  while (start < end && trimmed[start] === '/') start++;
  while (end > start && trimmed[end - 1] === '/') end--;
  const cleanPath = trimmed.slice(start, end);

  const eventPathPattern =
    /^event\/([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}|[0-9a-fA-F]{20})$/;
  const match = cleanPath.match(eventPathPattern);

  if (!match || !match[1]) {
    return null;
  }

  const eventId = match[1];

  if (!isValidEventId(eventId)) {
    return null;
  }

  return eventId;
}

export function parseEventDeepLink(url: string): {
  isValid: boolean;
  eventId: string | null;
  error?: string;
} {
  try {
    if (!url || typeof url !== 'string') {
      return {
        isValid: false,
        eventId: null,
        error: 'Invalid URL format',
      };
    }

    if (url.includes(':') && !url.includes('://')) {
      return {
        isValid: false,
        eventId: null,
        error: 'Invalid URL format',
      };
    }

    const customSchemeMatch = url.match(/^([a-zA-Z][a-zA-Z0-9+.-]*):\/\/(.+)$/);

    let urlToParse: string;

    if (customSchemeMatch) {
      const [, scheme, remainder] = customSchemeMatch;
      const schemeLower = scheme.toLowerCase();

      const dangerousProtocols = ['javascript', 'data', 'file', 'vbscript'];
      if (dangerousProtocols.includes(schemeLower)) {
        return {
          isValid: false,
          eventId: null,
          error: 'Dangerous protocol rejected',
        };
      }

      if (schemeLower === 'http' || schemeLower === 'https') {
        urlToParse = url;
      } else {
        if (APP_LINK_SCHEMES.includes(schemeLower)) {
          urlToParse = `https://protestbase.be/${remainder}`;
        } else {
          return {
            isValid: false,
            eventId: null,
            error: 'Unsupported custom scheme',
          };
        }
      }
    } else {
      urlToParse = url;
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(urlToParse);
    } catch (error) {
      return {
        isValid: false,
        eventId: null,
        error: 'Invalid URL format',
      };
    }

    const dangerousProtocols = ['javascript:', 'data:', 'file:', 'vbscript:'];
    if (dangerousProtocols.includes(parsedUrl.protocol.toLowerCase())) {
      return {
        isValid: false,
        eventId: null,
        error: 'Dangerous protocol rejected',
      };
    }

    const allowedHosts = ['protestbase.be', 'www.protestbase.be'];
    if (!allowedHosts.includes(parsedUrl.hostname.toLowerCase())) {
      return {
        isValid: false,
        eventId: null,
        error: 'Untrusted domain',
      };
    }

    if (parsedUrl.protocol.toLowerCase() === 'http:') {
      return {
        isValid: false,
        eventId: null,
        error: 'Insecure protocol rejected',
      };
    }

    if (parsedUrl.port) {
      return {
        isValid: false,
        eventId: null,
        error: 'Untrusted domain',
      };
    }

    if (parsedUrl.search) {
      return {
        isValid: false,
        eventId: null,
        error: 'Query parameters not allowed',
      };
    }

    if (parsedUrl.hash) {
      return {
        isValid: false,
        eventId: null,
        error: 'URL fragments not allowed',
      };
    }

    const path = parsedUrl.pathname;

    const eventId = validateEventDeepLink(path);

    if (!eventId) {
      return {
        isValid: false,
        eventId: null,
        error: 'Invalid event link format or event ID',
      };
    }

    return {
      isValid: true,
      eventId,
    };
  } catch (error) {
    return {
      isValid: false,
      eventId: null,
      error: 'Error parsing deep link',
    };
  }
}

export function buildEventDeepLinkPath(eventId: string): string | null {
  if (!isValidEventId(eventId)) {
    return null;
  }

  return `/event/${eventId}`;
}

export function eventPathFromLink(link: unknown): string | null {
  if (typeof link !== 'string' || link === '') {
    return null;
  }

  const eventId = HAS_SCHEME.test(link)
    ? parseEventDeepLink(link).eventId
    : validateEventDeepLink(link);
  return eventId ? buildEventDeepLinkPath(eventId) : null;
}
