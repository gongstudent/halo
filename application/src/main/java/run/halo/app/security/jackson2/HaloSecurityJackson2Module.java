package run.halo.app.security.jackson2;

import com.fasterxml.jackson.core.Version;
import com.fasterxml.jackson.databind.module.SimpleModule;
import org.springframework.security.jackson2.SecurityJackson2Modules;
import org.springframework.security.web.authentication.switchuser.SwitchUserGrantedAuthority;
import run.halo.app.security.authentication.login.HaloUser;
import run.halo.app.security.authentication.oauth2.HaloOAuth2AuthenticationToken;

/**
 * Halo security Jackson2 module.
 *
 * @author johnniang
 */
public class HaloSecurityJackson2Module extends SimpleModule {

    public HaloSecurityJackson2Module() {
        super(HaloSecurityJackson2Module.class.getName(), new Version(1, 0, 0, null, null, null));
    }

    @Override
    public void setupModule(SetupContext context) {
        SecurityJackson2Modules.enableDefaultTyping(context.getOwner());
        context.setMixInAnnotations(HaloUser.class, HaloUserMixin.class);
        // Social login was removed, but sessions created before that may still hold this token,
        // so its mixin is kept to make sure those sessions can still be deserialized.
        context.setMixInAnnotations(HaloOAuth2AuthenticationToken.class, HaloOAuth2AuthenticationTokenMixin.class);
        // Kept so that sessions created before user switching was removed can still be read.
        context.setMixInAnnotations(SwitchUserGrantedAuthority.class, SwitchUserGrantedAuthorityMixIn.class);
    }
}
