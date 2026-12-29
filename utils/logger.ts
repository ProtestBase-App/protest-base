const isDevelopment =
  typeof __DEV__ !== 'undefined' ? __DEV__ : process.env.NODE_ENV === 'development';

interface LogContext {
  [key: string]: any;
}

export const logger = {
  error: (message: string, context?: LogContext) => {
    if (isDevelopment) {
      console.error(message, context || '');
    }
  },

  warn: (message: string, context?: LogContext) => {
    if (isDevelopment) {
      console.warn(message, context || '');
    }
  },

  info: (message: string, context?: LogContext) => {
    if (isDevelopment) {
      console.log(message, context || '');
    }
  },

  debug: (message: string, context?: LogContext) => {
    if (isDevelopment) {
      console.debug(message, context || '');
    }
  },
};
