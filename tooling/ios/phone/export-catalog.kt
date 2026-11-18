// Run with the repository's unchanged PhoneToolCatalog.kt and Json.kt.
import com.deepseekhermes.huangfeiyun.phone.PhoneToolCatalog
import com.deepseekhermes.huangfeiyun.phone.Json
fun main() { print(Json.write(PhoneToolCatalog.listJson())) }
