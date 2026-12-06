package tr.dersdefteri.mobil;
import android.util.Base64;
import java.security.*;
import javax.crypto.*;
import javax.crypto.spec.*;
import java.nio.charset.StandardCharsets;
import org.json.*;

final class Secrets {
    static final SecureRandom random=new SecureRandom();
    static byte[] bytes(int length){byte[] v=new byte[length];random.nextBytes(v);return v;}
    static String enc(byte[] value){return Base64.encodeToString(value,Base64.NO_WRAP);}
    static byte[] dec(String value){return Base64.decode(value,Base64.DEFAULT);}
    static byte[] derive(String password,byte[] salt)throws Exception{
        if(password.length()<8 || password.length()>256)throw new Exception("Parola 8–256 karakter olmalı.");
        PBEKeySpec spec=new PBEKeySpec(password.toCharArray(),salt,150000,256);
        try{return SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();}finally{spec.clearPassword();}
    }
    static String hash(String password)throws Exception{
        byte[] salt=bytes(16);return enc(salt)+"."+enc(derive(password,salt));
    }
    static boolean matches(String pass,String hash)throws Exception{
        String[] parts=hash.split("\\.");return MessageDigest.isEqual(derive(pass,dec(parts[0])),dec(parts[1]));
    }
    static JSONObject seal(JSONObject data,String pass)throws Exception{
        byte[] salt=bytes(16),iv=bytes(12);
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE,new SecretKeySpec(derive(pass,salt),"AES"),new GCMParameterSpec(128,iv));
        return new JSONObject().put("format","ders-ogrenci-1").put("salt",enc(salt)).put("iv",enc(iv)).put("content",enc(cipher.doFinal(data.toString().getBytes(StandardCharsets.UTF_8))));
    }
    static JSONObject unseal(JSONObject data,String pass)throws Exception{
        if(!"ders-ogrenci-1".equals(data.optString("format")))throw new Exception("Öğretmenin verdiği öğrenci dosyasını seç.");
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE,new SecretKeySpec(derive(pass,dec(data.getString("salt"))),"AES"),new GCMParameterSpec(128,dec(data.getString("iv"))));
        try{return new JSONObject(new String(cipher.doFinal(dec(data.getString("content"))),StandardCharsets.UTF_8));}
        catch(GeneralSecurityException e){throw new Exception("Aktarım parolası yanlış veya dosya bozuk.");}
    }
}
