export const typeDefs = `#graphql
  scalar JSON

  type Query {
    health: String!
    pullChanges(input: PullChangesInput!): PullChangesResult!
    pullDecks(since: String!): PullDecksResult!
    "Che cosa propone un invito, prima di accettarlo."
    deckInvite(token: String!): DeckInvite!
    "Chi vede un mazzo dell'utente, e gli inviti ancora aperti."
    deckShares(deckId: String!): [DeckShare!]!
    "I mazzi altrui che l'utente puo' vedere."
    sharedDecks: [SharedDeck!]!
    "null: non condiviso con l'utente, o non piu'."
    sharedDeck(id: String!): SharedDeckContent
    "Le credenziali dell'utente, senza il segreto."
    apiCredentials: [ApiCredential!]!
    "Le carte possedute adesso. L'unica lettura permessa a una credenziale. after: nextAfter della pagina prima."
    collectionCards(after: String): CollectionCards!
  }

  type Mutation {
    createCollection(input: CreateCollectionInput!): Collection!
    pushEvents(input: PushEventsInput!): PushEventsResult!
    saveDeck(input: SaveDeckInput!): SaveDeckResult!
    createDeckInvite(deckId: String!): NewDeckInvite!
    "Restituisce l'ID con cui il mazzo compare in sharedDecks."
    acceptDeckInvite(token: String!): String!
    "Toglie l'accesso o annulla l'invito. Lo puo' fare il proprietario o chi e' invitato."
    endDeckShare(id: String!): Boolean!
    "Credenziale in sola lettura per la collezione personale."
    createApiCredential(name: String!): NewApiCredential!
    revokeApiCredential(id: String!): Boolean!
    "Elimina per sempre l'account e tutti i suoi dati."
    deleteAccount: Boolean!
  }

  type Subscription {
    ping: String!
  }

  input CreateCollectionInput {
    id: String!
    name: String!
  }

  type Collection {
    id: String!
    name: String!
  }

  input PushEventInput {
    eventId: String!
    collectionId: String!
    entityType: String!
    entityId: String!
    op: String!
    payload: JSON
    clientTs: String!
    actorUserId: String!
  }

  input PushEventsInput {
    deviceId: String!
    events: [PushEventInput!]!
  }

  type PushAck {
    eventId: String!
    status: String!
    reason: String
  }

  type PushEventsResult {
    serverCursor: String!
    acks: [PushAck!]!
  }

  input PullChangesInput {
    deviceId: String!
    sinceCursor: String!
    collectionIds: [String!]!
  }

  type PulledChange {
    collectionId: String!
    entityType: String!
    entityId: String!
    op: String!
    payload: JSON
    serverTs: String!
    serverCursor: String!
  }

  type PullChangesResult {
    nextCursor: String!
    changes: [PulledChange!]!
  }

  "Un mazzo dell'utente. Senza data: rimosso."
  type Deck {
    id: String!
    data: JSON
    updatedAt: String!
  }

  input SaveDeckInput {
    id: String!
    "Assente o null: rimuove il mazzo."
    data: JSON
    updatedAt: String!
  }

  type SaveDeckResult {
    saved: Boolean!
    "La versione del server, se era piu' recente di quella inviata."
    current: Deck
  }

  type PullDecksResult {
    next: String!
    decks: [Deck!]!
  }

  "Il segreto si puo' leggere solo qui, alla creazione."
  type NewDeckInvite {
    token: String!
    expiresAt: String!
  }

  type NewApiCredential {
    id: String!
    "Si puo' leggere solo qui, alla creazione."
    secret: String!
    expiresAt: String!
  }

  type ApiCredential {
    id: String!
    name: String!
    expiresAt: String!
    lastUsedAt: String
  }

  type CollectionCards {
    "Cambia a ogni modifica: se e' diversa tra due pagine, ricominciare."
    version: String!
    "null: ultima pagina."
    nextAfter: String
    cards: [CollectionCard!]!
  }

  type CollectionCard {
    "ID Scryfall della stampa; uguale a oracleId se l'edizione non e' nota."
    cardId: String!
    oracleId: String!
    name: String!
    quantity: Int!
    setCode: String
    collectorNumber: String
    lang: String
    updatedAt: String
  }

  "Nei tipi qui sotto un nome null e' una persona che non ha un nome da mostrare."
  type DeckInvite {
    deckName: String!
    ownerName: String
  }

  type DeckShare {
    id: String!
    accepted: Boolean!
    memberName: String
    "Entro quando si puo' accettare."
    expiresAt: String!
  }

  type SharedDeck {
    id: String!
    ownerName: String
    version: String!
  }

  type SharedDeckContent {
    version: String!
    data: JSON!
  }
`;
