import { ApolloClient, HttpLink, InMemoryCache, split } from "@apollo/client";
import { getMainDefinition } from "@apollo/client/utilities";
import { GraphQLWsLink } from "@apollo/client/link/subscriptions";
import { createClient } from "graphql-ws";
import { SetContextLink } from "@apollo/client/link/context";
import { loadJwt } from "../auth/storage";
import { API_URL, WS_URL } from "../config";

const HTTP_URI = `${API_URL}/graphql`;
const WS_URI = `${WS_URL}/graphql`;

const httpLink = new HttpLink({ uri: HTTP_URI });

// Un'intestazione gia' presente ha la precedenza: syncOnce fissa quella dell'account che sincronizza.
const authLink = new SetContextLink(async (prev) => {
    const token = await loadJwt();
    return {
        headers: {
            ...(token ? { authorization: `Bearer ${token}` } : {}),
            ...prev.headers,
        },
    };
});

const wsLink = new GraphQLWsLink(
    createClient({
        url: WS_URI,
        connectionParams: async () => {
            const token = await loadJwt();
            return token ? { authorization: `Bearer ${token}` } : {};
        },
    })
);

const splitLink = split(
    ({ query }) => {
        const def = getMainDefinition(query);
        return def.kind === "OperationDefinition" && def.operation === "subscription";
    },
    wsLink,
    authLink.concat(httpLink)
);

export const apolloClient = new ApolloClient({
    link: splitLink,
    cache: new InMemoryCache(),
});
