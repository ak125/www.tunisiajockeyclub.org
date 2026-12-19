import { data, redirect , Form, useActionData, useNavigation ,type  ActionFunctionArgs,type  LoaderFunctionArgs,type  MetaFunction } from "react-router";
import { Button } from '~/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card';
import { Input } from '~/components/ui/input';
import { Label } from '~/components/ui/label';
import { connecter, destinationSure, getUserFromSession, PAGE_MOT_DE_PASSE } from '~/utils/auth.server';

export const meta: MetaFunction = () => {
  return [
    { title: 'Connexion - Tunisia Jockey Club' },
    { name: 'description', content: 'Connectez-vous à votre compte Tunisia Jockey Club' },
  ];
};

export async function loader({ request }: LoaderFunctionArgs) {
  // Déjà connecté : pas besoin du formulaire.
  if (await getUserFromSession(request)) {
    throw redirect(destinationSure(new URL(request.url).searchParams.get('redirectTo')));
  }
  return null;
}

const MESSAGES = {
  identifiants: 'Email ou mot de passe invalide',
  trop_de_tentatives: 'Trop de tentatives. Réessayez dans quelques minutes.',
  indisponible: 'Service de connexion indisponible. Réessayez plus tard.',
} as const;

export async function action({ request }: ActionFunctionArgs) {
  const formData = await request.formData();
  const email = formData.get('email');
  const password = formData.get('password');

  if (typeof email !== 'string' || email.trim().length === 0) {
    return data({ errors: { email: 'Email requis', password: null } }, { status: 400 });
  }
  if (typeof password !== 'string' || password.length === 0) {
    return data({ errors: { email: null, password: 'Mot de passe requis' } }, { status: 400 });
  }

  const issue = await connecter(request, email, password);
  if (!issue.ok) {
    const statut = issue.raison === 'identifiants' ? 401 : issue.raison === 'trop_de_tentatives' ? 429 : 503;
    return data({ errors: { email: null, password: MESSAGES[issue.raison] } }, { status: statut });
  }
  if (issue.user.doitChangerMotDePasse) return redirect(PAGE_MOT_DE_PASSE, { headers: issue.headers });
  const destination = destinationSure(
    new URL(request.url).searchParams.get('redirectTo'),
    issue.user.role === 'admin' ? '/admin' : '/dashboard',
  );
  return redirect(destination, { headers: issue.headers });
}

export default function Login() {
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const isSubmitting = navigation.state === 'submitting';

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-50 to-green-100 flex items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-1">
          <CardTitle className="text-2xl font-bold text-center text-green-800">
            Tunisia Jockey Club
          </CardTitle>
          <CardDescription className="text-center text-green-700">
            Connectez-vous à votre compte
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Form method="post" className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                name="email"
                type="email"
                required
                placeholder="votre@email.com"
                className="w-full"
              />
              {actionData?.errors?.email && (
                <div className="text-red-500 text-sm">{actionData.errors.email}</div>
              )}
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="password">Mot de passe</Label>
              <Input
                id="password"
                name="password"
                type="password"
                required
                placeholder="Votre mot de passe"
                className="w-full"
              />
              {actionData?.errors?.password && (
                <div className="text-red-500 text-sm">{actionData.errors.password}</div>
              )}
            </div>
            
            <Button 
              type="submit" 
              className="w-full bg-green-600 hover:bg-green-700"
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Connexion...' : 'Se connecter'}
            </Button>
          </Form>
        </CardContent>
      </Card>
    </div>
  );
}