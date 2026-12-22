import { data, redirect , Form, useActionData, useNavigation ,type  ActionFunctionArgs,type  LoaderFunctionArgs,type  MetaFunction } from "react-router";
import { Button } from '~/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card';
import { Input } from '~/components/ui/input';
import { Label } from '~/components/ui/label';
import { sessionDe } from '~/server/convex/session.server';
import { connecter, destinationSure, getOptionalUser, PAGE_MOT_DE_PASSE } from '~/utils/auth.server';

export const meta: MetaFunction = () => {
  return [
    { title: 'Connexion - Tunisia Jockey Club' },
    { name: 'description', content: 'Connectez-vous à votre compte Tunisia Jockey Club' },
  ];
};

export async function loader({ request, context }: LoaderFunctionArgs) {
  // Déjà connecté : pas besoin du formulaire.
  if (await getOptionalUser({ context })) {
    throw redirect(destinationSure(new URL(request.url).searchParams.get('redirectTo')));
  }
  return null;
}

const MESSAGES = {
  identifiants: 'Identifiant ou mot de passe invalide',
  trop_de_tentatives: 'Trop de tentatives. Réessayez dans quelques minutes.',
  compte_desactive: 'Ce compte est désactivé.',
  indisponible: 'Service de connexion indisponible. Réessayez plus tard.',
} as const;

const STATUTS = { identifiants: 401, trop_de_tentatives: 429, compte_desactive: 403, indisponible: 503 } as const;

export async function action({ request, context }: ActionFunctionArgs) {
  const formData = await request.formData();
  const identifiant = formData.get('identifiant');
  const password = formData.get('password');

  if (typeof identifiant !== 'string' || identifiant.trim().length === 0) {
    return data({ errors: { identifiant: 'Identifiant requis', password: null } }, { status: 400 });
  }
  if (typeof password !== 'string' || password.length === 0) {
    return data({ errors: { identifiant: null, password: 'Mot de passe requis' } }, { status: 400 });
  }

  // Les cookies de session sont recopiés sur la réponse par le middleware racine.
  const issue = await connecter(sessionDe(context), identifiant, password);
  if (!issue.ok) {
    return data({ errors: { identifiant: null, password: MESSAGES[issue.raison] } }, { status: STATUTS[issue.raison] });
  }
  if (issue.user.doitChangerMotDePasse) return redirect(PAGE_MOT_DE_PASSE);
  return redirect(
    destinationSure(new URL(request.url).searchParams.get('redirectTo'), issue.user.role === 'admin' ? '/admin' : '/dashboard'),
  );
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
              <Label htmlFor="identifiant">Identifiant</Label>
              <Input
                id="identifiant"
                name="identifiant"
                type="text"
                required
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                className="w-full"
              />
              {actionData?.errors?.identifiant && (
                <div className="text-red-500 text-sm">{actionData.errors.identifiant}</div>
              )}
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="password">Mot de passe</Label>
              <Input
                id="password"
                name="password"
                type="password"
                required
                autoComplete="current-password"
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