import type { NextAuthOptions } from 'next-auth';
import GoogleProvider from 'next-auth/providers/google';
import { sql } from './db';

export const authOptions: NextAuthOptions = {
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    }),
  ],
  session: { strategy: 'jwt' },
  callbacks: {
    async jwt({ token, account }) {
      if (account?.provider === 'google') {
        const rows = await sql`
          INSERT INTO users (google_id, email, name, avatar)
          VALUES (${account.providerAccountId}, ${token.email!}, ${token.name ?? null}, ${token.picture ?? null})
          ON CONFLICT (google_id) DO UPDATE SET
            email = EXCLUDED.email,
            name  = EXCLUDED.name,
            avatar = EXCLUDED.avatar
          RETURNING id
        `;
        if (rows[0]) token.userId = rows[0].id as string;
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
