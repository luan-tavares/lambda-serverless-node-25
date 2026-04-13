type Context = {
    getRemainingTimeInMillis: () => number;
}

type Payload = {

}

export default function (payload: Payload, context: Context) {
    return { "payload": payload, "context": context }
}