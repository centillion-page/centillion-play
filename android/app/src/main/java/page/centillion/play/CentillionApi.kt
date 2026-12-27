package page.centillion.play
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject

/** Client for https://play.centillion.page/api/* — see API.md in repo root. */
object CentillionApi {
    private const val BASE = "https://play.centillion.page/api"
    private val client = OkHttpClient()
    /** Clerk session JWT from the WebView sign-in, if logged in. */
    @Volatile var clerkToken: String? = null

    private suspend fun call(req: Request): JSONObject = withContext(Dispatchers.IO) {
        client.newCall(req).execute().use { JSONObject(it.body?.string() ?: "{}") }
    }
    private fun get(path: String) = Request.Builder().url(BASE + path)
        .apply { clerkToken?.let { header("Authorization", "Bearer $it") } }.build()

    suspend fun version() = call(get("/version"))
    suspend fun games(topic: String? = null, q: String? = null) =
        call(get("/games" + listOfNotNull(topic?.let { "topic=$it" }, q?.let { "q=$it" })
            .joinToString("&", prefix = if (topic == null && q == null) "" else "?")))
    suspend fun game(id: String) = call(get("/games/$id"))
    suspend fun leaderboard(gameId: String, limit: Int = 20) =
        call(get("/leaderboard/$gameId?limit=$limit"))
    suspend fun postScore(gameId: String, score: Int, guestName: String? = null): JSONObject {
        val body = JSONObject().put("gameId", gameId).put("score", score)
        guestName?.let { body.put("guestName", it) }
        return call(Request.Builder().url("$BASE/scores")
            .apply { clerkToken?.let { header("Authorization", "Bearer $it") } }
            .post(body.toString().toRequestBody("application/json".toMediaType())).build())
    }
    suspend fun chat(room: String = "global", after: Long = 0) =
        call(get("/chat?room=$room&after=$after"))
    suspend fun me() = call(get("/me"))
}
