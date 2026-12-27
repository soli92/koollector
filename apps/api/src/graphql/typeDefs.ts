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
    "Le carte possedute adesso. E' cio' che puo' leggere una credenziale. after: nextAfter della pagina prima."
    collectionCards(after: String): CollectionCards!
    "Che cosa e' cambiato nella collezione, dal piu' recente. before: nextBefore della pagina prima."
    collectionHistory(before: String, oracleId: String): CollectionHistory!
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
    "Credenziale per la collezione personale: in sola lettura e senza mazzi, se non si chiede altro."
    createApiCredential(name: String!, canWrite: Boolean, canReadDecks: Boolean): NewApiCredential!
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
    canWrite: Boolean!
    "Legge anche i mazzi del titolare, dagli strumenti MCP."
    canReadDecks: Boolean!
    expiresAt: String!
    lastUsedAt: String
    "Uso anomalo negli ultimi 7 giorni: l'ultima volta oltre il limite di frequenza."
    limitedAt: String
    "Uso anomalo negli ultimi 7 giorni: l'ultima ora con molte richieste rifiutate."
    refusedAt: String
  }

  type CollectionCards {
    "Da indicare in pushEvents."
    collectionId: String!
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
    printedName: String
    quantity: Int!
    setCode: String
    setName: String
    collectorNumber: String
    lang: String
    imageUrl: String
    updatedAt: String
  }

  type CollectionHistory {
    "null: ultima pagina."
    nextBefore: String
    changes: [CollectionChange!]!
  }

  type CollectionChange {
    id: String!
    cardId: String!
    oracleId: String!
    name: String!
    setName: String
    collectorNumber: String
    lang: String
    from: Int!
    to: Int!
    "Quando e' arrivata al server."
    at: String!
    "app, access (una credenziale) oppure null: non registrato."
    source: String
    "Il nome della credenziale, anche se revocata."
    accessName: String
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
