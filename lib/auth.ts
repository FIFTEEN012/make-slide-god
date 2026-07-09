import type { NextAuthOptions } from 'next-auth';
import GoogleProvider from 'next-auth/providers/google';
import { sql } from './db';
import { env } from './env';

function resolveNextAuthUrl(): string | undefined {
  if (env.NEXTAUTH_URL) return env.NEXTAUTH_URL;
  const vercelUrl = process.env.VERCEL_URL?.trim();
  if (!vercelUrl) return undefined;
  return vercelUrl.startsWith('http') ? vercelUrl : `https://${vercelUrl}`;
}

const nextAuthUrl = resolveNextAuthUrl();
if (nextAuthUrl && !process.env.NEXTAUTH_URL) {
  process.env.NEXTAUTH_URL = nextAuthUrl;
}

export const authOptions: NextAuthOptions = {
  providers: [
    GoogleProvider({
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
    }),
  ],
  session: { strategy: 'jwt' },
  secret: env.NEXTAUTH_SECRET,
  callbacks: {
    async redirect({ url, baseUrl }) {
      if (url.startsWith('/')) return `${baseUrl}${url}`;

      try {
        const target = new URL(url);
        if (target.origin === baseUrl) return url;
      } catch {
        // Fall back to the app root for malformed callback URLs.
      }

      return baseUrl;
    },
    async jwt({ token, account, user, profile }) {
      const profileRecord = profile as Record<string, unknown> | undefined;

      if (!account?.provider && !token.userId && token.email) {
        const existingRows = await sql`
          SELECT id
          FROM users
          WHERE email = ${token.email}
          LIMIT 1
        `;
        if (existingRows[0]) {
          token.userId = existingRows[0].id as string;
        }
        return token;
      }

      if (account?.provider === 'google') {
        const googleId = account.providerAccountId || token.sub;
        const email = user?.email ?? token.email ?? (typeof profile?.email === 'string' ? profile.email : null);
        const name = user?.name ?? token.name ?? (typeof profile?.name === 'string' ? profile.name : null);
        const avatar = user?.image
          ?? (typeof token.picture === 'string' ? token.picture : null)
          ?? (typeof profileRecord?.picture === 'string' ? profileRecord.picture : null);

        if (!googleId || !email) {
          throw new Error('Google sign-in did not return the required profile information.');
        }

        const rows = await sql`
          INSERT INTO users (google_id, email, name, avatar)
          VALUES (${googleId}, ${email}, ${name}, ${avatar})
          ON CONFLICT (google_id) DO UPDATE SET
            email = EXCLUDED.email,
            name  = EXCLUDED.name,
            avatar = EXCLUDED.avatar
          RETURNING id
        `;
        if (rows[0]) {
          token.userId = rows[0].id as string;
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (token.userId && session.user) {
        session.user.id = token.userId as string;
      }
      return session;
    },
  },
  pages: { signIn: '/' },
};
