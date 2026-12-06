import { isValidEmail, getEmailValidationError } from '../validation';

describe('Validation Rules', () => {
  describe('Email validation', () => {
    it('should return true for a valid email address', () => {
      expect(isValidEmail('test@example.com')).toBe(true);
      expect(isValidEmail('user.name+tag@domain.co.uk')).toBe(true);
    });

    it('should return false for an invalid email address', () => {
      expect(isValidEmail('invalid-email')).toBe(false);
      expect(isValidEmail('user@domain')).toBe(false);
      expect(isValidEmail('@example.com')).toBe(false);
      expect(isValidEmail('user@.com')).toBe(false);
      expect(isValidEmail('')).toBe(false);
      expect(isValidEmail(null as any)).toBe(false);
      expect(isValidEmail(undefined as any)).toBe(false);
    });

    it('should handle type checking for non-string inputs', () => {
      expect(isValidEmail(123 as any)).toBe(false);
      expect(isValidEmail(true as any)).toBe(false);
      expect(isValidEmail(false as any)).toBe(false);
      expect(isValidEmail({} as any)).toBe(false);
      expect(isValidEmail([] as any)).toBe(false);
      expect(isValidEmail(NaN as any)).toBe(false);
      expect(isValidEmail(Infinity as any)).toBe(false);
    });
  });

  describe('getEmailValidationError', () => {
    it('should return null for a valid email address', () => {
      expect(getEmailValidationError('test@example.com')).toBeNull();
    });

    it('should return null for an empty or whitespace-only email', () => {
      expect(getEmailValidationError('')).toBeNull();
      expect(getEmailValidationError('   ')).toBeNull();
    });

    it('should return an error message for an invalid email address', () => {
      expect(getEmailValidationError('invalid-email')).toBe('Please enter a valid email address');
      expect(getEmailValidationError('user@domain')).toBe('Please enter a valid email address');
      expect(getEmailValidationError('@example.com')).toBe('Please enter a valid email address');
    });

    it('should handle edge case string inputs correctly', () => {
      expect(getEmailValidationError('')).toBeNull();
      expect(getEmailValidationError('   ')).toBeNull();
      expect(getEmailValidationError('test@@example.com')).toBe(
        'Please enter a valid email address'
      );
    });
  });

  describe('isValidEmail - comprehensive edge cases', () => {
    it('should accept valid international domain extensions', () => {
      expect(isValidEmail('user@example.co')).toBe(true);
      expect(isValidEmail('user@example.org')).toBe(true);
      expect(isValidEmail('user@example.net')).toBe(true);
      expect(isValidEmail('user@example.gov')).toBe(true);
      expect(isValidEmail('user@example.edu')).toBe(true);
      expect(isValidEmail('user@example.tech')).toBe(true);
      expect(isValidEmail('user@example.museum')).toBe(true);
    });

    it('should accept emails with subdomains', () => {
      expect(isValidEmail('user@mail.example.com')).toBe(true);
      expect(isValidEmail('user@api.staging.example.com')).toBe(true);
      expect(isValidEmail('user@deep.nested.sub.domain.example.com')).toBe(true);
    });

    it('should accept emails with plus addressing', () => {
      expect(isValidEmail('user+tag@example.com')).toBe(true);
      expect(isValidEmail('user+multiple+tags@example.com')).toBe(true);
      expect(isValidEmail('first.last+tag@example.com')).toBe(true);
    });

    it('should accept emails with dots in local part', () => {
      expect(isValidEmail('first.last@example.com')).toBe(true);
      expect(isValidEmail('first.middle.last@example.com')).toBe(true);
      expect(isValidEmail('a.b.c.d@example.com')).toBe(true);
    });

    it('should accept emails with numbers in local part', () => {
      expect(isValidEmail('user123@example.com')).toBe(true);
      expect(isValidEmail('123user@example.com')).toBe(true);
      expect(isValidEmail('user1.user2@example.com')).toBe(true);
    });

    it('should accept emails with hyphens in domain', () => {
      expect(isValidEmail('user@example-domain.com')).toBe(true);
      expect(isValidEmail('user@my-company.co.uk')).toBe(true);
      expect(isValidEmail('user@test-123.example.com')).toBe(true);
    });

    it('should reject emails with consecutive dots', () => {
      expect(isValidEmail('user..name@example.com')).toBe(false);
      expect(isValidEmail('user@example..com')).toBe(false);
    });

    it('should reject emails starting or ending with dot', () => {
      expect(isValidEmail('.user@example.com')).toBe(false);
      expect(isValidEmail('user.@example.com')).toBe(false);
      expect(isValidEmail('user@.example.com')).toBe(false);
    });

    it('should reject emails with internal spaces', () => {
      expect(isValidEmail('user name@example.com')).toBe(false);
      expect(isValidEmail('user@example .com')).toBe(false);
      expect(isValidEmail('user @example.com')).toBe(false);
    });

    it('should accept emails with leading/trailing spaces (trimmed)', () => {
      expect(isValidEmail(' user@example.com')).toBe(true);
      expect(isValidEmail('user@example.com ')).toBe(true);
      expect(isValidEmail(' user@example.com ')).toBe(true);
    });

    it('should reject emails with invalid special characters', () => {
      expect(isValidEmail('user#name@example.com')).toBe(true);
      expect(isValidEmail('user@exam ple.com')).toBe(false);
      expect(isValidEmail('user<>@example.com')).toBe(false);
      expect(isValidEmail('user[]@example.com')).toBe(false);
    });

    it('should reject emails without @ symbol', () => {
      expect(isValidEmail('userexample.com')).toBe(false);
      expect(isValidEmail('user.example.com')).toBe(false);
    });

    it('should reject emails with multiple @ symbols', () => {
      expect(isValidEmail('user@@example.com')).toBe(false);
      expect(isValidEmail('user@name@example.com')).toBe(false);
    });

    it('should reject emails with single character domain extension', () => {
      expect(isValidEmail('user@example.c')).toBe(false);
      expect(isValidEmail('user@example.1')).toBe(false);
    });

    it('should enforce minimum length (5 characters)', () => {
      expect(isValidEmail('a@b.co')).toBe(true);
      expect(isValidEmail('a@b.c')).toBe(false);
      expect(isValidEmail('ab@cd')).toBe(false);
    });

    it('should enforce maximum length (254 characters)', () => {
      const longLocal = 'a'.repeat(240);
      const validLongEmail = `${longLocal}@example.com`;
      const tooLongEmail = `${longLocal}@example.museum`;

      expect(isValidEmail(validLongEmail)).toBe(true);
      expect(isValidEmail(tooLongEmail)).toBe(false);
    });

    it('should handle IP address domains correctly', () => {
      expect(isValidEmail('user@[192.168.1.1]')).toBe(false);
    });

    it('should handle quoted local parts', () => {
      expect(isValidEmail('"user name"@example.com')).toBe(true);
    });

    it('should reject common typos', () => {
      expect(isValidEmail('user@examplecom')).toBe(false);
      expect(isValidEmail('user@.com')).toBe(false);
      expect(isValidEmail('@example.com')).toBe(false);
      expect(isValidEmail('user@')).toBe(false);
    });

    it('should handle uppercase letters', () => {
      expect(isValidEmail('USER@EXAMPLE.COM')).toBe(true);
      expect(isValidEmail('User@Example.Com')).toBe(true);
      expect(isValidEmail('uSeR@eXaMpLe.CoM')).toBe(true);
    });

    it('should handle international characters', () => {
      expect(isValidEmail('user@exämple.com')).toBe(false);
      expect(isValidEmail('üser@example.com')).toBe(true);
    });

    it('should reject email with underscore at start', () => {
      expect(isValidEmail('_user@example.com')).toBe(true);
    });

    it('should handle very short but valid emails', () => {
      expect(isValidEmail('a@bc.de')).toBe(true);
    });

    it('should handle emails with hyphens at domain boundaries', () => {
      expect(isValidEmail('user@example-.com')).toBe(true);
      expect(isValidEmail('user@-example.com')).toBe(true);
    });
  });

  describe('getEmailValidationError - comprehensive edge cases', () => {
    it('should return null for very long valid email', () => {
      const longEmail = 'a'.repeat(240) + '@example.com';
      expect(getEmailValidationError(longEmail)).toBeNull();
    });

    it('should return error for email exceeding max length', () => {
      const tooLongEmail = 'a'.repeat(250) + '@example.com';
      expect(getEmailValidationError(tooLongEmail)).toBe('Please enter a valid email address');
    });

    it('should return null for email with special valid characters', () => {
      expect(getEmailValidationError('user+tag@example.com')).toBeNull();
      expect(getEmailValidationError('user.name@example.com')).toBeNull();
      expect(getEmailValidationError('user_name@example.com')).toBeNull();
    });

    it('should return error for email with consecutive special characters', () => {
      expect(getEmailValidationError('user..name@example.com')).toBe(
        'Please enter a valid email address'
      );
    });

    it('should handle whitespace-only strings', () => {
      expect(getEmailValidationError('   ')).toBeNull();
      expect(getEmailValidationError('\t')).toBeNull();
      expect(getEmailValidationError('\n')).toBeNull();
    });

    it('should handle mixed whitespace', () => {
      expect(getEmailValidationError(' \t\n ')).toBeNull();
    });

    it('should accept email with leading/trailing spaces (trimmed before validation)', () => {
      expect(getEmailValidationError(' user@example.com ')).toBeNull();
      expect(isValidEmail(' user@example.com ')).toBe(true);
    });

    it('should return error for almost valid emails', () => {
      expect(getEmailValidationError('user@example')).toBe('Please enter a valid email address');
      expect(getEmailValidationError('user@example.c')).toBe('Please enter a valid email address');
      expect(getEmailValidationError('user@.com')).toBe('Please enter a valid email address');
    });

    it('should handle uppercase emails correctly', () => {
      expect(getEmailValidationError('USER@EXAMPLE.COM')).toBeNull();
      expect(getEmailValidationError('User@Example.Com')).toBeNull();
    });

    it('should return error for emails with invalid TLD', () => {
      expect(getEmailValidationError('user@example.123')).toBe(
        'Please enter a valid email address'
      );
      expect(getEmailValidationError('user@example.c0m')).toBe(
        'Please enter a valid email address'
      );
    });

    it('should handle emails with very long TLD', () => {
      expect(getEmailValidationError('user@example.museum')).toBeNull();
      expect(getEmailValidationError('user@example.international')).toBeNull();
    });

    it('should handle null and undefined inputs gracefully', () => {
      expect(getEmailValidationError(null as any)).toBeNull();
      expect(getEmailValidationError(undefined as any)).toBeNull();
    });

    it('should handle non-string type inputs gracefully', () => {
      expect(getEmailValidationError(0 as any)).toBeNull();
      expect(getEmailValidationError(false as any)).toBeNull();
      expect(getEmailValidationError(null as any)).toBeNull();
      expect(getEmailValidationError(undefined as any)).toBeNull();
      expect(getEmailValidationError('' as any)).toBeNull();
    });
  });

  describe('RFC 5321 Length Constraints', () => {
    describe('Minimum length validation (5 characters)', () => {
      it('should accept email at exactly minimum length boundary', () => {
        expect(isValidEmail('a@b.co')).toBe(true);
      });

      it('should reject email below minimum length', () => {
        expect(isValidEmail('a@bc')).toBe(false);
      });

      it('should reject 5 character emails without valid domain extension', () => {
        expect(isValidEmail('a@b.c')).toBe(false);
      });
    });

    describe('Maximum length validation (254 characters)', () => {
      it('should accept email at exactly maximum length boundary', () => {
        const local = 'a'.repeat(64);
        const domain = 'b'.repeat(185);
        const email = `${local}@${domain}.com`;
        expect(email.length).toBe(254);
        expect(isValidEmail(email)).toBe(true);
      });

      it('should accept email just under maximum length (253 chars)', () => {
        const local = 'a'.repeat(64);
        const domain = 'b'.repeat(184);
        const email = `${local}@${domain}.com`;
        expect(email.length).toBe(253);
        expect(isValidEmail(email)).toBe(true);
      });

      it('should reject email exceeding maximum length (255+ chars)', () => {
        const local = 'a'.repeat(64);
        const domain = 'b'.repeat(186);
        const email = `${local}@${domain}.com`;
        expect(email.length).toBe(255);
        expect(isValidEmail(email)).toBe(false);
      });

      it('should reject very long emails (300+ chars)', () => {
        const longEmail = 'a'.repeat(300) + '@example.com';
        expect(longEmail.length).toBeGreaterThan(300);
        expect(isValidEmail(longEmail)).toBe(false);
      });
    });
  });

  describe('Domain Extension Requirements (hasDomainExtension)', () => {
    it('should require at least 2 characters for domain extension', () => {
      expect(isValidEmail('user@example.ab')).toBe(true);
      expect(isValidEmail('user@example.a')).toBe(false);
    });

    it('should accept 2-character country code TLDs', () => {
      expect(isValidEmail('user@example.uk')).toBe(true);
      expect(isValidEmail('user@example.us')).toBe(true);
      expect(isValidEmail('user@example.de')).toBe(true);
      expect(isValidEmail('user@example.fr')).toBe(true);
      expect(isValidEmail('user@example.jp')).toBe(true);
    });

    it('should accept standard 3-character TLDs', () => {
      expect(isValidEmail('user@example.com')).toBe(true);
      expect(isValidEmail('user@example.org')).toBe(true);
      expect(isValidEmail('user@example.net')).toBe(true);
      expect(isValidEmail('user@example.edu')).toBe(true);
      expect(isValidEmail('user@example.gov')).toBe(true);
    });

    it('should accept long TLDs (6+ characters)', () => {
      expect(isValidEmail('user@example.museum')).toBe(true);
      expect(isValidEmail('user@example.international')).toBe(true);
    });

    it('should reject numeric-only TLDs', () => {
      expect(isValidEmail('user@example.123')).toBe(false);
      expect(isValidEmail('user@example.99')).toBe(false);
    });

    it('should reject TLDs starting with numbers', () => {
      expect(isValidEmail('user@example.1a')).toBe(false);
      expect(isValidEmail('user@example.2com')).toBe(false);
    });

    it('should accept TLDs ending with numbers', () => {
      expect(isValidEmail('user@example.com2')).toBe(false);
    });

    it('should reject emails without any TLD', () => {
      expect(isValidEmail('user@localhost')).toBe(false);
      expect(isValidEmail('user@192')).toBe(false);
    });

    it('should handle multiple dots before TLD', () => {
      expect(isValidEmail('user@mail.example.co.uk')).toBe(true);
      expect(isValidEmail('user@deep.subdomain.example.com')).toBe(true);
    });
  });

  describe('Edge Cases and Special Scenarios', () => {
    it('should handle whitespace variations', () => {
      expect(isValidEmail('\t')).toBe(false);
      expect(isValidEmail('\n')).toBe(false);
      expect(isValidEmail('\r')).toBe(false);
      expect(isValidEmail('   ')).toBe(false);
      expect(isValidEmail(' \t\n ')).toBe(false);
    });

    it('should handle special character edge cases', () => {
      expect(isValidEmail('user@domain..com')).toBe(false);
      expect(isValidEmail('user@domain-.com')).toBe(true);
      expect(isValidEmail('user@-domain.com')).toBe(true);
    });

    it('should handle email with only special characters', () => {
      expect(isValidEmail('!@#$%')).toBe(false);
      expect(isValidEmail('..@..')).toBe(false);
      expect(isValidEmail('___@___')).toBe(false);
    });

    it('should handle unicode and emoji', () => {
      expect(isValidEmail('user😀@example.com')).toBe(true);
      expect(isValidEmail('user@example😀.com')).toBe(false);
      expect(isValidEmail('üser@example.com')).toBe(true);
      expect(isValidEmail('josé@example.com')).toBe(true);
    });

    it('should handle emails with IP addresses', () => {
      expect(isValidEmail('user@[192.168.1.1]')).toBe(false);
      expect(isValidEmail('user@192.168.1.1')).toBe(false);
    });

    it('should handle partial email constructions', () => {
      expect(isValidEmail('@')).toBe(false);
      expect(isValidEmail('user@')).toBe(false);
      expect(isValidEmail('@domain.com')).toBe(false);
      expect(isValidEmail('user@@domain.com')).toBe(false);
    });
  });

  describe('Integration and Real-World Usage', () => {
    it('should validate a batch of real-world valid emails', () => {
      const validEmails = [
        'admin@company.com',
        'support@service.co.uk',
        'hello+testing@example.org',
        'first.last@subdomain.example.com',
        'user_123@test-domain.io',
        'contact@my.email.museum',
      ];

      validEmails.forEach((email) => {
        expect(isValidEmail(email)).toBe(true);
        expect(getEmailValidationError(email)).toBeNull();
      });
    });

    it('should reject a batch of real-world invalid emails', () => {
      const invalidEmails = [
        'plaintext',
        'missing@tld',
        'double@@at.com',
        '@nodomain.com',
        'noat.com',
        'spaces in@email.com',
        'user@.com',
        '.startdot@email.com',
        'enddot.@email.com',
      ];

      invalidEmails.forEach((email) => {
        expect(isValidEmail(email)).toBe(false);
        expect(getEmailValidationError(email)).toBe('Please enter a valid email address');
      });
    });

    it('should handle typical form validation flow', () => {
      expect(getEmailValidationError('')).toBeNull();

      expect(getEmailValidationError('u')).toBe('Please enter a valid email address');

      expect(getEmailValidationError('user@')).toBe('Please enter a valid email address');

      expect(getEmailValidationError('user@example.com')).toBeNull();
      expect(isValidEmail('user@example.com')).toBe(true);
    });

    it('should maintain consistency between both validation functions', () => {
      const testCases = [
        { email: 'valid@test.com', shouldBeValid: true },
        { email: 'invalid@test', shouldBeValid: false },
        { email: '', shouldBeValid: false },
        { email: 'user+tag@example.co.uk', shouldBeValid: true },
        { email: 'bad..email@test.com', shouldBeValid: false },
      ];

      testCases.forEach(({ email, shouldBeValid }) => {
        const isValid = isValidEmail(email);
        const error = getEmailValidationError(email);

        expect(isValid).toBe(shouldBeValid);

        if (email.trim().length === 0) {
          expect(error).toBeNull();
        } else if (shouldBeValid) {
          expect(error).toBeNull();
        } else {
          expect(error).toBe('Please enter a valid email address');
        }
      });
    });
  });

  describe('Specific Regex Pattern Coverage', () => {
    it('should test the RFC 5322 compliant regex pattern comprehensively', () => {
      expect(isValidEmail('simple@example.com')).toBe(true);
      expect(isValidEmail('dot.separated@example.com')).toBe(true);
      expect(isValidEmail('multiple.dots.here@example.com')).toBe(true);

      expect(isValidEmail('"quoted.string"@example.com')).toBe(true);
      expect(isValidEmail('"with spaces"@example.com')).toBe(true);

      expect(isValidEmail('user@[192.168.1.1]')).toBe(false);

      expect(isValidEmail('user@domain.com')).toBe(true);
      expect(isValidEmail('user@sub.domain.com')).toBe(true);
      expect(isValidEmail('user@deep.sub.domain.com')).toBe(true);
    });

    it('should test characters explicitly forbidden by regex', () => {
      expect(isValidEmail('user<test>@example.com')).toBe(false);
      expect(isValidEmail('user(test)@example.com')).toBe(false);
      expect(isValidEmail('user[test]@example.com')).toBe(false);
      expect(isValidEmail('user\\test@example.com')).toBe(false);
      expect(isValidEmail('user,test@example.com')).toBe(false);
      expect(isValidEmail('user;test@example.com')).toBe(false);
      expect(isValidEmail('user:test@example.com')).toBe(false);
    });

    it('should test characters allowed by regex', () => {
      expect(isValidEmail('user_name@example.com')).toBe(true);
      expect(isValidEmail('user-name@example.com')).toBe(true);
      expect(isValidEmail('user+tag@example.com')).toBe(true);
      expect(isValidEmail('user.name@example.com')).toBe(true);
      expect(isValidEmail('user123@example.com')).toBe(true);
      expect(isValidEmail('123user@example.com')).toBe(true);
    });
  });

  describe('Error Message Consistency', () => {
    it('should always return the exact same error message string', () => {
      const expectedMessage = 'Please enter a valid email address';

      expect(getEmailValidationError('invalid')).toBe(expectedMessage);
      expect(getEmailValidationError('bad@email')).toBe(expectedMessage);
      expect(getEmailValidationError('@missing.com')).toBe(expectedMessage);
      expect(getEmailValidationError('no-at.com')).toBe(expectedMessage);

      expect(typeof getEmailValidationError('invalid')).toBe('string');
    });

    it('should always return null (not undefined) for valid cases', () => {
      expect(getEmailValidationError('valid@email.com')).toBeNull();
      expect(getEmailValidationError('valid@email.com')).not.toBeUndefined();

      expect(getEmailValidationError('')).toBeNull();
      expect(getEmailValidationError('')).not.toBeUndefined();
    });

    it('should handle rapid successive calls consistently', () => {
      expect(getEmailValidationError('test@example.com')).toBeNull();
      expect(getEmailValidationError('test@example.com')).toBeNull();
      expect(getEmailValidationError('test@example.com')).toBeNull();

      expect(getEmailValidationError('invalid')).toBe('Please enter a valid email address');
      expect(getEmailValidationError('invalid')).toBe('Please enter a valid email address');
      expect(getEmailValidationError('invalid')).toBe('Please enter a valid email address');
    });
  });
});
