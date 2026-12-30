package com.elioground.until80;

import android.car.Car;
import android.car.VehiclePropertyIds;
import android.car.hardware.CarPropertyValue;
import android.car.hardware.property.CarPropertyManager;
import android.content.Context;
import android.util.Log;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.function.Consumer;

/** 배터리와 충전 상태를 읽어 웹에 넘길 JSON 을 만든다. 차가 주지 않는 값은 null 로 둔다. */
final class CarFeed implements CarPropertyManager.CarPropertyEventCallback {
    private static final String TAG = "until80";
    private static final int[] WATCH = {
        VehiclePropertyIds.EV_BATTERY_LEVEL,
        VehiclePropertyIds.EV_CHARGE_STATE,
        VehiclePropertyIds.EV_CHARGE_TIME_REMAINING,
    };

    private final Map<Integer, Object> values = new HashMap<>();
    private final Consumer<String> out;
    private Car car;
    private String last = "";

    CarFeed(Consumer<String> out) {
        this.out = out;
    }

    void start(Context context) {
        if (car != null) return;
        try {
            car = Car.createCar(context);
            CarPropertyManager props = (CarPropertyManager) car.getCarManager(Car.PROPERTY_SERVICE);
            read(props, VehiclePropertyIds.INFO_EV_BATTERY_CAPACITY);
            for (int id : WATCH) {
                read(props, id);
                watch(props, id);
            }
        } catch (RuntimeException e) {
            Log.w(TAG, "차량 값을 읽지 못함", e);
        }
        send();
    }

    void stop() {
        if (car != null) car.disconnect();
        car = null;
    }

    /** 페이지를 새로 읽은 뒤 마지막 값을 다시 보낸다. */
    void resend() {
        last = "";
        send();
    }

    private void read(CarPropertyManager props, int id) {
        try {
            CarPropertyValue<?> v = props.getProperty(id, 0);
            if (v != null) put(v);
        } catch (RuntimeException e) {
            Log.w(TAG, VehiclePropertyIds.toString(id) + " 없음: " + e);
        }
    }

    private void watch(CarPropertyManager props, int id) {
        try {
            // 배터리와 남은 시간은 연속 값이라 ONCHANGE 로는 새 값이 오지 않는다
            props.registerCallback(this, id, CarPropertyManager.SENSOR_RATE_NORMAL);
        } catch (RuntimeException e) {
            Log.w(TAG, VehiclePropertyIds.toString(id) + " 알림 없음: " + e);
        }
    }

    private void put(CarPropertyValue<?> v) {
        if (v.getStatus() == CarPropertyValue.STATUS_AVAILABLE) values.put(v.getPropertyId(), v.getValue());
        else values.remove(v.getPropertyId());
    }

    @Override
    public void onChangeEvent(CarPropertyValue v) {
        put(v);
        send();
    }

    @Override
    public void onErrorEvent(int id, int area) {
        values.remove(id);
        send();
    }

    private float number(int id) {
        Object v = values.get(id);
        return v instanceof Number ? ((Number) v).floatValue() : Float.NaN;
    }

    private void send() {
        float cap = number(VehiclePropertyIds.INFO_EV_BATTERY_CAPACITY); // Wh
        float level = number(VehiclePropertyIds.EV_BATTERY_LEVEL); // Wh
        float left = number(VehiclePropertyIds.EV_CHARGE_TIME_REMAINING); // 초
        int state = (int) number(VehiclePropertyIds.EV_CHARGE_STATE); // 1 충전 중, 2 다 참
        String json = "{\"capKwh\":" + json(cap / 1000) + ",\"pct\":" + json((float) Math.floor(level / cap * 100))
            + ",\"leftMin\":" + json((float) Math.floor(left / 60))
            + ",\"state\":\"" + (state == 1 ? "charging" : state == 2 ? "full" : "idle") + "\"}";
        if (json.equals(last)) return;
        last = json;
        Log.i(TAG, json);
        out.accept(json);
    }

    private static String json(float v) {
        return Float.isNaN(v) || Float.isInfinite(v) ? "null" : String.format(Locale.ROOT, "%.1f", v);
    }
}
